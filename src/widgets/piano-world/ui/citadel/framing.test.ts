import { expect, it } from "vitest";
import { Raycaster, Vector3 } from "three";
import { bays, chambers, flights, KEEP } from "../../engine/citadel";
import { terrainBlocked, terrainCameraBlocked } from "../../engine/terrain";
import { TERRAINS } from "../../engine/terrains";
import { REGIONS } from "../../engine/regions";
import { clearKeepCamera, frameKeep, keepZoom } from "./framing";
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

function frame(x: number, y: number, z: number, yaw = 0) {
  const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  const floor = new Vector3(x, y, z);
  const look = floor.clone().add(new Vector3(0, 0.6, -1.2));
  eye.add(floor);
  frameKeep(eye, look, floor, y);
  return eye.sub(floor);
}

it("holds the normal follow distance and aim on arrival, including a sideways orbit", () => {
  const { x, y, z } = KEEP.entry;
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) {
    for (const at of [z, z + 1]) {
      const player = new Vector3(x, y, at);
      const axis = new Vector3(0, 1, 0);
      const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(axis, yaw).add(player);
      const look = new Vector3(0, 0.6, -1.2).applyAxisAngle(axis, yaw).add(player);
      const normal = eye.clone(),
        target = look.clone();
      frameKeep(eye, look, player, y);
      clearKeepCamera(eye, look, player, y, yaw);
      expect(keepZoom(eye, player, y, 390 / 844)).toBe(1);
      expect(eye.distanceTo(normal)).toBeCloseTo(0);
      expect(look.distanceTo(target)).toBeCloseTo(0);
    }
  }
});

it("lowers the view along the watercourse without changing deck framing", () => {
  for (const z of [8, 13, 18]) expect(frame(34, 0, z).y).toBeLessThan(5);
  expect(frame(21, 6, -6).y).toBeLessThan(4.4);
  expect(frame(-11, 32, -10).toArray()).toEqual(REGIONS.citadel.camera);
});

function follow(player: Vector3, yaw: number) {
  const axis = new Vector3(0, 1, 0);
  const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(axis, yaw).add(player);
  const look = new Vector3(0, 0.6, -1.2).applyAxisAngle(axis, yaw).add(player);
  frameKeep(eye, look, player, player.y);
  clearKeepCamera(eye, look, player, player.y, yaw);
  return { eye, look };
}

it("keeps the eye inside the furnished bays across the doorway, corners and the full orbit", () => {
  for (const bay of bays) {
    for (const [side, depth] of [
      [0, 0],
      [0, 2.36],
      [-2.1, 1],
      [2.1, 1],
      [0, -1.8],
      [2.1, -1.4],
    ]) {
      const p = new Vector3(bay.x + side, bay.y, bay.z + bay.face * depth);
      // The adjoining towers and the summit planter occupy some corners.
      const occupied = terrainBlocked(TERRAINS.citadel, p.x, p.z, p.y);
      if (side === 0 && depth >= 0) expect(occupied).toBe(false);
      if (occupied) continue;
      for (let i = 0; i < 16; i++) {
        const { eye } = follow(p, (i * Math.PI) / 8);
        const at = JSON.stringify({ p, eye, i });
        expect(Math.abs(eye.x - bay.x), at).toBeLessThan(2.6);
        expect(Math.abs(eye.z - bay.z), at).toBeLessThan(2.45);
        expect(eye.y - bay.y, at).toBeLessThan(4.6);
        expect(eye.y - bay.y, at).toBeGreaterThan(2.5);
        const zoom = keepZoom(eye, p, p.y, 390 / 844);
        expect(zoom, at).toBeLessThan(0.65);
      }
    }
  }
});

it("keeps the camera inside each chamber, including both nave floors", () => {
  for (const room of chambers) {
    const { x1, x2, z1, z2, y, ceiling } = room;
    const sample = [
      [(x1 + x2) / 2, y, (z1 + z2) / 2],
      [x1 + 1, y, z2 - 1],
      [x2 - 1, y, z1 + 1],
    ];
    if (y === 28) sample.push([26, 28, -9], [39, 38, -23], [39, 38, -3], [45, 33, -19]);
    for (const [x, height, z] of sample) {
      if (terrainBlocked(TERRAINS.citadel, x, z, height)) continue;
      const p = new Vector3(x, height, z);
      for (let i = 0; i < 16; i++) {
        const { eye } = follow(p, (i * Math.PI) / 8);
        const at = JSON.stringify({ p, eye, i });
        expect(eye.x, at).toBeGreaterThan(x1);
        expect(eye.x, at).toBeLessThan(x2);
        expect(eye.z, at).toBeGreaterThan(z1);
        expect(eye.z, at).toBeLessThan(z2);
        expect(eye.y, at).toBeLessThan(ceiling);
        expect(eye.y, at).toBeGreaterThan(height + 2.3);
      }
    }
  }
});

it("keeps the whole boom clear of the store, canopies, gallery floors and stairwells", () => {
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
      const { eye } = follow(player, (i * Math.PI) / 6);
      const point = new Vector3();
      for (let j = 1; j <= 24; j++) {
        point.lerpVectors(new Vector3(x, y + 1.3, z), eye, j / 24);
        if (terrainCameraBlocked(TERRAINS.citadel, point.x, point.y, point.z, 0.1)) {
          throw new Error(JSON.stringify({ player, eye, point, i }));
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

it("can see past the lip of the deck to the lower gallery", () => {
  const top = new Vector3(-11, 32, -13.62);
  const { eye } = follow(top, 0);
  const lamp = new Vector3(-10.5, 7.6, -16.4);
  for (let i = 1; i < 150; i++) {
    const p = eye.clone().lerp(lamp, i / 150);
    expect(terrainCameraBlocked(TERRAINS.citadel, p.x, p.y, p.z, 0.1), JSON.stringify(p)).toBe(false);
  }
});
