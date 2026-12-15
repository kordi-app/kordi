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
  const near = followKeep(state, eye, look, player, floor, yaw, offset, dt, tilt);
  const direction = eye.clone().sub(look);
  const pitch = Math.atan2(direction.y, Math.hypot(direction.x, direction.z));
  const boundary = eye.clone().lerp(look, Math.min(1, near / state.distance));
  return { eye, boundary, look, pitch, near, distance: state.distance, clearance: state.clearance };
}

it("starts in a low, forward view and respects the requested orbit", () => {
  const { x, y, z } = KEEP.entry;
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
    const player = new Vector3(x, y, z);
    const { eye, look, pitch, near, distance } = follow(player, yaw);
    expect(look.toArray()).toEqual([x, y + 1.55, z]);
    expect(near).toBeCloseTo(0.1);
    expect(Math.atan2(eye.x - x, eye.z - z)).toBeCloseTo(yaw);
    expect(pitch).toBeLessThan(Math.PI / 9);
    expect(distance).toBeGreaterThan(3);
    expect(distance).toBeLessThanOrEqual(Math.hypot(offset.z, offset.y - 1.55));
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
      const { eye, look, pitch } = follow(p, 0, state, dt, floor);
      expect(eye.x).toBeCloseTo(x);
      expect(eye.z).toBeGreaterThan(z);
      expect(pitch).toBeCloseTo(expected, 6);
      expect(look.y).toBeLessThan(y + 2);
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

// The eye can see into the next room, but the entire visible segment must
// stay clear of masonry, including lintels and corners beside openings.
function checkOrbit(player: Vector3) {
  if (terrainBlocked(TERRAINS.citadel, player.x, player.z, player.y)) return;
  const sample = new Vector3();
  for (let i = 0; i < 16; i++) {
    const { look, boundary, eye, pitch } = follow(player, (i * Math.PI) / 8);
    expect(eye.distanceTo(look)).toBeCloseTo(Math.hypot(8, 2.4), 6);
    expect(pitch).toBeCloseTo(defaultPitch, 6);
    for (let j = 1; j <= 48; j++) {
      sample.lerpVectors(look, boundary, j / 48);
      if (terrainCameraBlocked(TERRAINS.citadel, sample.x, sample.y, sample.z, 0.08))
        throw new Error(JSON.stringify({ player, sample, boundary, i }));
    }
  }
}

it("keeps walls solid at the back, sides and threshold of every gallery", () => {
  expect(keepZoom(390 / 844)).toBeLessThan(0.65);
  for (const { x, y, z, face, depth } of bays) {
    for (const side of [-2.1, 0, 2.1]) {
      for (const d of [-depth / 2 + 1.2, 0, depth / 2 - 0.64])
        checkOrbit(new Vector3(x + side, y, z + face * d));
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
    expect(follow(new Vector3(x, y, z), yaw).near).toBeCloseTo(0.1, 6);
  }
  const centre = new Vector3(-32.15, 32, -7.25);
  for (let i = 0; i < 16; i++) expect(follow(centre, i * Math.PI / 8).near).toBeCloseTo(0.1, 6);
});

it("keeps the visible segment clear of the store, canopies, gallery floors and stairwells", () => {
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
  for (const [x, y, z] of samples) {
    const player = new Vector3(x, y, z);
    for (let i = 0; i < 12; i++) {
      const { boundary, look } = follow(player, (i * Math.PI) / 6);
      const point = new Vector3();
      for (let j = 1; j <= 24; j++) {
        point.lerpVectors(look, boundary, j / 24);
        if (terrainCameraBlocked(TERRAINS.citadel, point.x, point.y, point.z, 0.1)) {
          throw new Error(JSON.stringify({ player, boundary, point, i }));
        }
      }
    }
  }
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

it("keeps the subject in front of the eye and waits for a sustained opening at any frame rate", () => {
  for (const fps of [30, 60, 120]) {
    const state = createKeepCamera();
    const dt = 1 / fps;
    const p = new Vector3(0, 12, 51);
    const tick = () => follow(p, Math.PI, state, dt);
    const far = tick().clearance;
    p.z = 45.43;
    const close = tick();
    expect(close.clearance).toBeLessThan(0.4);
    const arm = Math.hypot(offset.z, offset.y - 1.55);
    expect(close.distance).toBeCloseTo(arm);
    expect(close.eye.distanceTo(close.look)).toBeCloseTo(arm);
    expect(close.boundary.z).toBeGreaterThan(45);
    expect(close.pitch).toBeCloseTo(defaultPitch);
    expect(p.toArray()).toEqual([0, 12, 45.43]);

    p.z = 51;
    for (let i = 0; i < Math.floor(fps * 0.17); i++) expect(tick().clearance).toBeCloseTo(close.clearance, 6);
    let previous = close.clearance;
    for (let i = 0; i < fps * 3; i++) {
      const { clearance: distance, eye, look } = tick();
      expect(eye.distanceTo(look)).toBeCloseTo(arm);
      expect(distance).toBeGreaterThanOrEqual(previous);
      expect(distance).toBeLessThanOrEqual(far);
      expect(distance - previous).toBeLessThan((far * 3.4) / fps);
      previous = distance;
    }
    expect(previous).toBeCloseTo(far, 2);
    expect(tick().distance).toBeCloseTo(arm);
  }
});

it("clamps manual pitch without changing the orbit radius when looking down in the open", () => {
  const state = createKeepCamera();
  const p = new Vector3(0, 12, 51);
  const start = follow(p, 0, state);
  for (const input of [Math.PI, 0, defaultPitch]) {
    for (let i = 0; i < 90; i++) {
      const { eye, look } = follow(p, 0, state, 1 / 60, p.y, input);
      expect(eye.distanceTo(look)).toBeCloseTo(start.distance, 5);
      expect(state.hold).toBe(0);
    }
    expect(state.pitch).toBeCloseTo(Math.min(input, maxPitch));
  }
  const up = follow(p, 0, createKeepCamera(), 1 / 60, p.y, -Math.PI);
  expect(up.pitch).toBeCloseTo(minPitch);
  expect(up.eye.y).toBeGreaterThan(p.y);
});
