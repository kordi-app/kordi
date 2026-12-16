import { expect, it } from "vitest";
import { Box3, Ray, Raycaster, Vector3 } from "three";
import { bays, cameraWalls, chambers, flights, KEEP } from "../../engine/citadel";
import { terrainBlocked, terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { REGIONS } from "../../engine/regions";
import { createKeepCamera, followKeep, keepZoom, defaultPitch, minPitch, maxPitch } from "./framing";
import { vessel } from "./harbour";
import { galleryRoof, Workshop } from "./workshop";

it("keeps the ship's rendered rigging out of the walking lane on both sides of the deck", () => {
  const workshop = new Workshop();
  vessel(workshop);
  const ship = workshop.build();
  try {
    const ray = new Raycaster();
    ray.far = 22;
    for (const z of [-10.7, -10, -9.3]) {
      for (const y of [32.2, 32.6, 33, 33.4, 33.8]) {
        ray.set(new Vector3(-19.5, y, z), new Vector3(1, 0, 0));
        const hits = ray.intersectObject(ship.group).map((hit) => hit.point.toArray());
        expect(hits, JSON.stringify({ y, z })).toEqual([]);
      }
    }
  } finally {
    ship.dispose();
  }
});

const offset = new Vector3(...REGIONS.citadel.camera);
const arm = Math.hypot(offset.z, offset.y - 1.55);
function follow(
  player: Vector3,
  yaw: number,
  state = createKeepCamera(),
  dt = 1 / 60,
  floor = player.y,
  tilt = defaultPitch,
) {
  const eye = new Vector3(),
    look = new Vector3();
  followKeep(state, eye, look, player, floor, yaw, offset, dt, tilt);
  const direction = eye.clone().sub(look);
  const pitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
  return { eye, look, pitch, distance: eye.distanceTo(look) };
}

it("starts in a low, forward view and respects the requested orbit", () => {
  const { x, y, z } = KEEP.entry;
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
    const player = new Vector3(x, y, z);
    const { eye, look, pitch, distance } = follow(player, yaw);
    expect(look.distanceTo(new Vector3(x, y + 1.55, z))).toBeLessThan(1e-6);
    expect(distance).toBeCloseTo(arm);
    expect(Math.atan2(eye.x - x, eye.z - z)).toBeCloseTo(yaw);
    expect(pitch).toBeLessThan(Math.PI / 9);
  }
});

it("does not tip or swivel on the stairs, at either end of the mast or while falling", () => {
  const expected = follow(new Vector3(0, 12, 51), 0).pitch;
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const state = createKeepCamera();
    for (const [x, y, z, floor] of [
      [45, 28, -7],
      [45, 36.625, -26],
      [45, 38, -30.32],
      [-11, 32, -13.62],
      [-11, 21, -14, 32],
      [-10.5, 6, -16.4],
      [34, 0, 13],
      [21, 6, -6],
    ]) {
      const p = new Vector3(x, y, z);
      const { eye, pitch } = follow(p, 0, state, dt, floor);
      expect(eye.x).toBeCloseTo(x);
      expect(eye.z).toBeGreaterThan(z);
      expect(pitch).toBeCloseTo(expected, 6);
      expect(state.height + 1.55).toBeLessThan(y + 2);
    }
  }
});

it("damps touch rotation across the angle seam and settles while standing still", () => {
  const state = createKeepCamera();
  const player = new Vector3(45, 36.625, -26);
  follow(player, Math.PI - 0.04, state);
  const yaw = -Math.PI + 0.04;
  follow(player, yaw, state);
  expect(state.yaw).toBeGreaterThan(Math.PI - 0.04);
  expect(state.yaw).toBeLessThan(Math.PI);
  for (let i = 0; i < 300; i++) follow(player, yaw, state);
  const previous = follow(player, yaw, state);
  for (let i = 0; i < 60; i++) {
    const current = follow(player, yaw, state);
    expect(current.eye.distanceTo(previous.eye)).toBeLessThan(0.00001);
    expect(current.look.distanceTo(previous.look)).toBeLessThan(0.00001);
  }
});

// Test against the actual masonry without the camera's safety margin.
// This also catches a camera which crossed a thin wall and emerged behind it.
const masonry = cameraWalls.map(({ x, z, w, d, top, h }) => new Box3(
  new Vector3(x - w / 2, top - h, z - d / 2),
  new Vector3(x + w / 2, top, z + d / 2),
));

function checkOrbit(player: Vector3) {
  if (terrainBlocked(TERRAINS.citadel, player.x, player.z, player.y)) return;
  const state = createKeepCamera();
  const hit = new Vector3();
  for (let i = 0; i < 64; i++) {
    const { eye, look, pitch, distance } = follow(player, i * Math.PI / 32, state);
    const sight = new Ray(look, eye.clone().sub(look).normalize());
    const throughWall = masonry.some(box => sight.intersectBox(box, hit) && hit.distanceTo(look) < distance);
    expect(throughWall, JSON.stringify({ player, eye, look })).toBe(false);
    expect(distance).toBeGreaterThan(0);
    expect(distance).toBeLessThanOrEqual(arm + 1e-6);
    expect(look.x).toBeCloseTo(player.x, 6);
    expect(look.z).toBeCloseTo(player.z, 6);
    expect(sight.direction.x).toBeCloseTo(Math.sin(state.yaw) * Math.cos(defaultPitch), 6);
    expect(sight.direction.z).toBeCloseTo(Math.cos(state.yaw) * Math.cos(defaultPitch), 6);
    expect(pitch).toBeCloseTo(defaultPitch, 6);
  }
}

it("stays inside the enclosing walls while orbiting in every gallery", () => {
  expect(keepZoom(390 / 844)).toBeLessThan(0.65);
  for (const { x, y, z, face, depth } of bays) {
    for (const side of [-2.1, 0, 2.1]) {
      for (const d of [-depth / 2 + 1.2, 0, depth / 2 - 0.64])
        checkOrbit(new Vector3(x + side, y, z + face * d));
    }
  }
});

it("stops just inside the sail loft back wall during a half-turn beside the desk", () => {
  const player = new Vector3(-45.22, 20, 54.42);
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    for (let frame = 0; frame <= fps * 2; frame++) {
      const yaw = Math.PI * Math.max(0, 1 - frame / fps);
      const { eye, pitch, distance } = follow(player, yaw, state, 1 / fps);
      expect(eye.z).toBeLessThan(56.6);
      if (frame === 0) expect(distance).toBeCloseTo(arm, 6);
      if (frame === fps * 2) expect(eye.z).toBeCloseTo(56.42, 2);
      expect(pitch).toBeCloseTo(defaultPitch, 6);
    }
  }
});

it("checks all chamber corners and both floors of the nave through a full turn", () => {
  for (const { x1, x2, z1, z2, y } of chambers) {
    checkOrbit(new Vector3((x1 + x2) / 2, y, (z1 + z2) / 2));
    for (const x of [x1 + 1, x2 - 1]) {
      for (const z of [z1 + 1, z2 - 1]) checkOrbit(new Vector3(x, y, z));
    }
  }
  for (const [x, y, z] of [[26, 28, -9], [39, 38, -23], [39, 38, -3], [45, 33, -19]])
    checkOrbit(new Vector3(x, y, z));
});

it("leaves the camera unobstructed through arches and at the customs turning point", () => {
  for (const [x, y, z, yaw] of [
    [-29, 32, -5, Math.PI / 2], [-29, 32, -5, 0], [-29, 32, -11, Math.PI],
    [-43, 20, 51, Math.PI / 2], [-56, 26, -18, Math.PI],
  ]) {
    expect(follow(new Vector3(x, y, z), yaw).distance).toBeCloseTo(arm, 6);
  }
  const centre = new Vector3(-32.15, 32, -7.25);
  for (let i = 0; i < 16; i++) expect(follow(centre, i * Math.PI / 8).distance).toBeCloseTo(arm, 6);
});

it("keeps the chosen angle clear of walls at the store, canopies, gallery floors and stairwells", () => {
  const samples = [
    [-8, 12, 36],
    [0, 12, 46],
    [-29, 32, -5],
    [19, 0, 21],
    [21, 6, -3],
    [26, 28, -9],
    [39, 38, -23],
    [39, 38, 0],
    [48, 22, 9],
    [-23, 52, -39],
    [33, 50, -38],
  ];
  for (const { treads } of flights) {
    for (const { x, z, top } of [treads[0], treads[Math.floor(treads.length / 2)], treads.at(-1)!])
      samples.push([x, top, z]);
  }
  for (const [x, y, z] of samples) checkOrbit(new Vector3(x, y, z));
});

it("keeps each pair of roof slopes on its own bay with a continuous ridge", () => {
  const roof = galleryRoof();
  roof.computeBoundingBox();
  expect(roof.boundingBox!.max.x).toBeCloseTo(3);
  expect(roof.boundingBox!.min.x).toBeCloseTo(-3);
  expect(roof.boundingBox!.max.z).toBeLessThan(3.6);
  expect(roof.boundingBox!.min.z).toBeGreaterThan(-3.6);
  const p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 5.9) expect(Math.abs(p.getZ(i))).toBeLessThan(0.25);
  }
  roof.dispose();
});

it("keeps the view across the deck level with the rest of the walk", () => {
  const state = createKeepCamera();
  const p = new Vector3(-11, 32, -10);
  for (let i = 0; i <= 40; i++) {
    p.z = -10 - i * 0.09;
    const { eye, look } = follow(p, 0, state);
    expect(eye.z).toBeGreaterThan(p.z);
    expect(eye.y - look.y).toBeCloseTo(0.3 * (eye.z - p.z));
  }
});

it("never pulls in or eases back out when crossing the cathedral pillar", () => {
  // The pillar at (34, -18) is directly between the camera and the player.
  expect(terrainCameraBlocked(TERRAINS.citadel, 34, 30.75, -18, 0.1)).toBe(true);
  for (const fps of [30, 60, 120]) {
    for (const pitch of [minPitch, defaultPitch, maxPitch]) {
      const state = createKeepCamera();
      const p = new Vector3(37, 28, -22);
      const tick = () => follow(p, 0, state, 1 / fps, p.y, pitch);
      const initial = tick().eye.sub(p);
      for (let i = 0; i <= 3 * fps; i++) {
        p.x = 37 - 3 * Math.min(2, i / fps);
        const { eye, distance } = tick();
        expect(eye.sub(p).distanceTo(initial)).toBeLessThan(1e-6);
        expect(distance).toBeCloseTo(arm, 6);
      }
    }
  }
});

it("ignores the mast, railings and lamps even when they intersect the camera arm", () => {
  for (const [x, y, z, yaw, pitch] of [
    [-8, 32, -10, 0, defaultPitch],
    [3, 32, -8, Math.PI / 2, minPitch],
    [5.8, 12, 22, 0, defaultPitch],
  ]) {
    const view = follow(new Vector3(x, y, z), yaw, createKeepCamera(), 1 / 60, y, pitch);
    expect(view.distance).toBeCloseTo(arm, 6);
  }
});

it("respects the round wall of the gate tower and the open space beside it", () => {
  const across = follow(new Vector3(11, 12, 46), Math.PI / 2);
  expect(across.eye.x).toBeCloseTo(15 - 2.6 - 0.25, 5);
  const beside = follow(new Vector3(11, 12, 49), Math.PI / 2);
  expect(beside.distance).toBeCloseTo(arm, 6);
});

it("softens a sideways crossing at the edge of the store without changing the heading", () => {
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    const player = new Vector3(-7, 12, 45.43);
    let previous = arm;
    for (let i = 0; i <= fps; i++) {
      player.x = -7 + 4.4 * i / fps;
      const { eye, distance } = follow(player, Math.PI, state, 1 / fps);
      expect(previous - distance).toBeLessThan(arm / 2);
      expect(state.yaw).toBe(Math.PI);
      if (player.x > -4.5) expect(eye.z).toBeGreaterThan(45.1);
      previous = distance;
    }
  }
});

it("tracks only the approaching store wall and eases back to full distance after clearing it", () => {
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    const player = new Vector3(0, 12, 54);
    const tick = () => follow(player, Math.PI, state, 1 / fps);
    expect(tick().distance).toBeCloseTo(arm, 6);
    for (let i = 1; i <= 2 * fps; i++) {
      player.z = 54 - 8.57 * i / (2 * fps);
      const { eye, pitch } = tick();
      expect(eye.z).toBeGreaterThan(45.1);
      expect(eye.z).toBeCloseTo(Math.max(45.18, player.z - 8), 2);
      expect(pitch).toBeCloseTo(defaultPitch, 6);
    }
    expect(tick().eye.y).toBeGreaterThan(player.y + 2.5);
    let previous = state.distance;
    player.z = 54;
    for (let i = 1; i <= 2 * fps; i++) {
      const { distance } = tick();
      expect(distance).toBeGreaterThanOrEqual(previous);
      expect(distance).toBeLessThanOrEqual(arm + 1e-6);
      if (i === fps / 10) {
        expect(distance).toBeGreaterThan(arm / 4);
        expect(distance).toBeLessThan(arm / 2);
      }
      previous = distance;
    }
    expect(previous).toBeCloseTo(arm, 5);
  }
});

it("resets the shortened arm on entry and keeps the lens above a jump against the wall", () => {
  const state = createKeepCamera();
  const p = new Vector3(0, 13, 45.43);
  for (const pitch of [minPitch, defaultPitch, maxPitch]) {
    state.ready = false;
    const view = follow(p, Math.PI, state, 1 / 60, 12, pitch);
    expect(view.eye.z).toBeCloseTo(45.18, 4);
    expect(view.eye.y).toBeGreaterThan(p.y + 2.4);
    expect(view.pitch).toBeCloseTo(pitch, 6);
  }
  state.ready = false;
  expect(follow(new Vector3(0, 12, 51), 0, state).distance).toBeCloseTo(arm, 6);
});

it("holds the chosen angle through a long stop behind a pillar or wall at every frame rate", () => {
  for (const p of [new Vector3(34, 28, -22), new Vector3(-45.22, 20, 54.42)]) {
    for (const fps of [30, 60, 120]) {
      const state = createKeepCamera();
      const initial = follow(p, 0, state, 1 / fps);
      for (let i = 0; i < 5 * fps; i++) {
        const { eye, distance } = follow(p, 0, state, 1 / fps);
        expect(eye.distanceTo(initial.eye)).toBeLessThan(1e-6);
        expect(distance).toBeCloseTo(initial.distance, 6);
      }
    }
  }
});

it("preserves a slow crossing, a stop behind the post and the direction of the next step", () => {
  const state = createKeepCamera();
  const p = new Vector3(34.3, 28, -22);
  for (let i = 0; i <= 300; i++) {
    p.x = 34.3 - Math.min(i, 120) / 400 - Math.max(0, i - 240) * 0.06;
    follow(p, 0, state);
    expect(state.yaw).toBe(0);
  }
});

it("allows a manual turn from behind the pillar without adding an angle on re-entry", () => {
  const p = new Vector3(34, 28, -22);
  const state = createKeepCamera();
  for (let i = 0; i < 120; i++) follow(p, 0, state);
  const input = -Math.PI / 4;
  follow(p, input, state);
  expect(state.yaw).toBeLessThan(0);
  expect(state.yaw).toBeGreaterThan(input);
  for (let i = 0; i < 120; i++) follow(p, input, state);
  expect(state.yaw).toBeCloseTo(input, 6);
  state.ready = false;
  follow(p, 0, state);
  expect(state.yaw).toBe(0);
});

it("clamps manual pitch without changing the orbit radius when looking down in the open", () => {
  const state = createKeepCamera();
  const p = new Vector3(0, 12, 51);
  const start = follow(p, 0, state);
  for (const input of [Math.PI, 0, defaultPitch]) {
    for (let i = 0; i < 90; i++) {
      const { eye, look } = follow(p, 0, state, 1 / 60, p.y, input);
      expect(eye.distanceTo(look)).toBeCloseTo(start.distance, 5);
    }
    expect(state.pitch).toBeCloseTo(Math.min(input, maxPitch));
  }
  const up = follow(p, 0, createKeepCamera(), 1 / 60, p.y, -Math.PI);
  expect(up.pitch).toBeCloseTo(minPitch);
  expect(up.eye.y).toBeGreaterThan(p.y);
});
