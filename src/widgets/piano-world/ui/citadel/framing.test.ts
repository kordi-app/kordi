import { expect, it } from "vitest";
import { Raycaster, Vector3 } from "three";
import { bays, chambers, flights, KEEP } from "../../engine/citadel";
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

// Compare the rendered eye against the player's pivot, including every
// intermediate angle. A constant zoom alone would miss a retracted camera.
function checkOrbit(player: Vector3) {
  if (terrainBlocked(TERRAINS.citadel, player.x, player.z, player.y)) return;
  const pivot = player.clone().add(new Vector3(0, 1.55, 0));
  const state = createKeepCamera();
  for (let i = 0; i < 64; i++) {
    const { eye, look, pitch } = follow(player, i * Math.PI / 32, state);
    expect(eye.distanceTo(pivot)).toBeCloseTo(arm, 6);
    expect(look.distanceTo(pivot)).toBeCloseTo(0, 6);
    expect(pitch).toBeCloseTo(defaultPitch, 6);
  }
}

it("holds the orbit at the back, sides and threshold of every gallery", () => {
  expect(keepZoom(390 / 844)).toBeLessThan(0.65);
  for (const { x, y, z, face, depth } of bays) {
    for (const side of [-2.1, 0, 2.1]) {
      for (const d of [-depth / 2 + 1.2, 0, depth / 2 - 0.64])
        checkOrbit(new Vector3(x + side, y, z + face * d));
    }
  }
});

it("holds the full orbit during a half-turn beside the sail loft desk", () => {
  const player = new Vector3(-45.22, 20, 54.42);
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    for (let frame = 0; frame <= fps * 2; frame++) {
      const yaw = Math.PI * Math.max(0, 1 - frame / fps);
      const { eye, pitch, distance } = follow(player, yaw, state, 1 / fps);
      expect(distance).toBeCloseTo(arm, 6);
      expect(eye.distanceTo(player)).toBeCloseTo(offset.length(), 6);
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

it("keeps a fixed radius by the store, canopies, gallery floors and stairwells", () => {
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

it("never pulls in or eases back out when crossing the cathedral pillar or the salt store wall", () => {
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
        // The camera may turn round a persistent wall after the crossing.
        if (i <= 2 * fps) expect(eye.clone().sub(p).distanceTo(initial)).toBeLessThan(1e-6);
        expect(eye.distanceTo(p)).toBeCloseTo(initial.length(), 6);
        expect(eye.y - p.y).toBeCloseTo(initial.y, 6);
        expect(distance).toBeCloseTo(arm, 6);
      }
    }
    const state = createKeepCamera();
    for (const z of [51, 45.43, 51]) {
      const p = new Vector3(0, 12, z);
      for (let i = 0; i < fps; i++) {
        const { eye } = follow(p, Math.PI, state, 1 / fps);
        expect(eye.distanceTo(p)).toBeCloseTo(offset.length(), 6);
      }
    }
  }
});

it("waits behind a pillar, moves along one arc and holds the clear side at every frame rate", () => {
  const p = new Vector3(34, 28, -22);
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    let previous = 0;
    for (let i = 0; i <= 2 * fps; i++) {
      const { eye, distance } = follow(p, 0, state, 1 / fps);
      if (i / fps < 0.35) expect(state.yaw).toBe(0);
      expect(Math.abs(state.yaw - previous)).toBeLessThan(3 / fps);
      expect(Math.abs(state.yaw)).toBeGreaterThanOrEqual(Math.abs(previous));
      expect(eye.distanceTo(p)).toBeCloseTo(offset.length(), 6);
      expect(distance).toBeCloseTo(arm, 6);
      previous = state.yaw;
    }
    expect(Math.abs(state.yaw)).toBeGreaterThan(0.2);
    expect(Math.abs(state.yaw)).toBeLessThan(Math.PI / 4);
    expect(state.sight.turn).toBe(0);
  }
});

it("keeps the chosen heading on a slow crossing and stops correcting as soon as walking resumes", () => {
  const state = createKeepCamera();
  const p = new Vector3(34.3, 28, -22);
  for (let i = 0; i <= 120; i++) {
    p.x = 34.3 - i / 400;
    follow(p, 0, state);
    expect(state.yaw).toBe(0);
  }
  for (let i = 0; i < 32; i++) follow(p, 0, state);
  const mid = state.yaw;
  expect(state.sight.turn).not.toBe(0);
  for (let i = 0; i < 60; i++) {
    p.x -= 0.06;
    follow(p, 0, state);
    expect(state.yaw).toBeCloseTo(mid, 8);
  }
  expect(state.sight.turn).toBe(0);
});

it("yields to manual input during recovery and clears the correction on re-entry", () => {
  const p = new Vector3(34, 28, -22);
  const state = createKeepCamera();
  for (let i = 0; i < 32; i++) follow(p, 0, state);
  const mid = state.yaw;
  expect(state.sight.turn).not.toBe(0);
  const input = -0.15 * Math.sign(mid);
  follow(p, input, state);
  expect(state.sight.turn).toBe(0);
  expect(Math.abs(state.yaw)).toBeLessThan(Math.abs(mid));
  expect(Math.abs(state.yaw - mid)).toBeLessThan(0.05);
  state.ready = false;
  follow(p, 0, state);
  expect(state.yaw).toBe(0);
  expect(state.sight.bias).toBe(0);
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
