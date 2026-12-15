import { expect, it } from "vitest";
import { Raycaster, Vector3 } from "three";
import { bays, flights, KEEP, naveWall } from "../../engine/citadel";
import { terrainBlocked } from "../../engine/terrain";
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
    ray.far = 48;
    for (const z of [-15.7, -15, -14.3]) {
      for (const y of [32.2, 32.6, 33, 33.4, 33.8]) {
        ray.set(new Vector3(-24, y, z), new Vector3(1, 0, 0));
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
      const normal = eye.clone(), target = look.clone();
      frameKeep(eye, look, player, y);
      clearKeepCamera(eye, look, player, y, yaw);
      expect(keepZoom(eye, player, y, 390 / 844)).toBe(1);
      expect(eye.distanceTo(normal)).toBeCloseTo(0);
      expect(look.distanceTo(target)).toBeCloseTo(0);
    }
  }
});

it("fits under the gate and the prison ceiling", () => {
  for (const z of [26, 28, 31, 33, 35]) expect(frame(0, 12, z).y).toBeLessThan(5);
  expect(frame(0, 6, -12).y).toBeLessThan(4.4);
  expect(frame(0, 32, -15).toArray()).toEqual(REGIONS.citadel.camera);
});

function follow(player: Vector3, yaw: number) {
  const axis = new Vector3(0, 1, 0);
  const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(axis, yaw).add(player);
  const look = new Vector3(0, .6, -1.2).applyAxisAngle(axis, yaw).add(player);
  frameKeep(eye, look, player, player.y);
  clearKeepCamera(eye, look, player, player.y, yaw);
  return { eye, look };
}

it("keeps the eye inside all 40 rooms across the doorway, corners and the full orbit", () => {
  for (const bay of bays) {
    for (const [side, depth] of [[0, 0], [0, 2.36], [-2.1, 1], [2.1, 1], [0, -1.8], [2.1, -1.4]]) {
      const p = new Vector3(bay.x + side, bay.y, bay.z + bay.face * depth);
      // The adjoining towers and the summit planter occupy some corners.
      const occupied = terrainBlocked(TERRAINS.citadel, p.x, p.z, p.y);
      if (side === 0 && depth >= 0) expect(occupied).toBe(false);
      if (occupied) continue;
      for (let i = 0; i < 16; i++) {
        const { eye } = follow(p, i * Math.PI / 8);
        const at = JSON.stringify({ p, eye, i });
        expect(Math.abs(eye.x - bay.x), at).toBeLessThan(2.6);
        expect(Math.abs(eye.z - bay.z), at).toBeLessThan(2.45);
        expect(eye.y - bay.y, at).toBeLessThan(4.6);
        expect(eye.y - bay.y, at).toBeGreaterThan(2.5);
        const zoom = keepZoom(eye, p, p.y, 390 / 844);
        expect(zoom, at).toBeLessThan(.65);
      }
    }
  }
});

it("keeps the nave view on the player's side of the outer wall during a turn", () => {
  for (const x of [32.1, 40, 48.1]) {
    for (const z of [-29, -21, -12.6]) {
      const p = new Vector3(x, 32, z);
      for (let i = 0; i < 16; i++) {
        const { eye } = follow(p, i * Math.PI / 8);
        expect(eye.x).toBeGreaterThanOrEqual(32);
        expect(eye.x).toBeLessThan(naveWall);
        expect(eye.z).toBeGreaterThan(-29.5);
        expect(eye.z).toBeLessThan(-12.5);
        expect(eye.y).toBeLessThanOrEqual(42);
      }
    }
  }
});

it("stops the camera before the gate wall and the canal piers", () => {
  const wall = follow(new Vector3(-4.5, 12, 31), 0);
  expect(wall.eye.z).toBeLessThan(32.7);
  expect(follow(new Vector3(-4, 0, 18), 0).eye.z).toBeLessThan(24.1);
  expect(follow(new Vector3(38, 6, -6), 0).eye.z).toBeLessThan(-4.9);
});

it("keeps the canal stairway above the treads and outside the gate tower on return", () => {
  const canal = flights.find(({ treads }) => treads[0].x === 12 && treads[0].top < 1)!;
  for (const { x, top, z } of canal.treads) {
    const down = frame(x, top, z);
    const end = canal.treads[canal.treads.length - 1];
    const riseBehind = Math.min(end.top - top, down.z * .5);
    expect(down.y - riseBehind).toBeGreaterThan(2.9);
    for (const yaw of [Math.PI, Math.PI - .18, Math.PI + .18]) {
      const up = frame(x, top, z, yaw);
      expect(top + up.y < 11.5 || z + up.z > 37.5).toBe(true);
    }
  }
});

it("clears the roof when turning away from the arcade on a touch screen", () => {
  const turn = frame(0, 12, 9, Math.PI);
  expect(turn.z).toBeGreaterThan(-9);
  expect(turn.z).toBeLessThan(-6);
  expect(frame(0, 12, 9, 0).z).toBeGreaterThan(12);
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
