import { expect, it } from "vitest";
import { Raycaster, Vector3 } from "three";
import { bays, flights } from "../../engine/citadel";
import { REGIONS } from "../../engine/regions";
import { frameKeep } from "./framing";
import { vessel } from "./harbour";
import { galleryRoof, Workshop } from "./workshop";

it("keeps the ship's rendered rigging out of the walking lane on both sides of the deck", () => {
  const workshop = new Workshop();
  vessel(workshop);
  const ship = workshop.build(new Vector3());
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

function frame(x: number, y: number, z: number, yaw = 0, portrait = false) {
  const eye = new Vector3(...REGIONS.citadel.camera).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  const floor = new Vector3(x, y, z);
  const look = floor.clone().add(new Vector3(0, 0.6, -1.2));
  eye.add(floor);
  frameKeep(eye, look, floor, y, portrait);
  return eye.sub(floor);
}

it("fits under the gate and the prison ceiling and preserves the entry panorama", () => {
  for (const z of [26, 28, 31, 33, 35]) expect(frame(0, 12, z).y).toBeLessThan(5);
  expect(frame(0, 6, -12).y).toBeLessThan(4.4);
  expect(frame(0, 12, 51).z).toBe(27);
  expect(frame(0, 12, 51, Math.PI / 2, true).x).toBeCloseTo(37);
  expect(frame(0, 32, -15).toArray()).toEqual(REGIONS.citadel.camera);
});

it("looks through the gallery door or over the back wall as the camera turns", () => {
  for (const { x, y, z, face } of bays) {
    const front = frame(x, y, z, face === 1 ? 0 : Math.PI);
    const back = frame(x, y, z, face === 1 ? Math.PI : 0);
    expect(front.z * face).toBeGreaterThan(6);
    expect(front.y).toBeLessThan(4.4);
    expect(back.y).toBeGreaterThan(6);
    expect(Math.abs(back.z)).toBeLessThan(3);
  }
});

it("keeps the canal stairway above the treads and outside the gate tower on return", () => {
  const canal = flights.find(({ treads }) => treads[0].x === 12 && treads[0].top < 1)!;
  for (const { x, top, z } of canal.treads) {
    const down = frame(x, top, z);
    const end = canal.treads[canal.treads.length - 1];
    const riseBehind = Math.min(end.top - top, down.z * .5);
    expect(down.y - riseBehind).toBeGreaterThan(2.9);
    for (const yaw of [Math.PI, Math.PI - .18, Math.PI + .18]) {
      const up = frame(x, top, z, yaw, true);
      expect(top + up.y < 11.5 || z + up.z > 37.5).toBe(true);
    }
  }
});

it("clears the roof when turning away from the arcade on a touch screen", () => {
  const turn = frame(0, 12, 9, Math.PI, true);
  expect(turn.z).toBeGreaterThan(-9);
  expect(turn.z).toBeLessThan(-6);
  expect(frame(0, 12, 9, 0, true).z).toBeGreaterThan(12);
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
