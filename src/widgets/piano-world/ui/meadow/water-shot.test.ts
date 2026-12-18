import { expect, it } from "vitest";
import { createHunt, petDelay } from "../../engine/meadow-hunt";
import { createWaterShot, stepWaterShot } from "./water-shot";

it("tracks a moving slime, lands on the actual hit and keeps the splash there after death", () => {
  const h = createHunt(), shot = createWaterShot();
  const s = h.monsters[0];
  s.hp = 1;
  h.pet = { id: 0, due: petDelay };
  h.time = .12;
  stepWaterShot(shot, h, true, false);
  expect(shot.age).toBeCloseTo(-.1);
  expect(shot.aim).toBe(1);
  expect(shot.target.x).toBe(s.x);
  h.pet = null;
  h.time = petDelay;
  s.hp = 0;
  h.hits.push({ source: "pet", target: 0, x: 3, z: 9, damage: 3, fatal: true, critical: false });
  stepWaterShot(shot, h, true, false);
  expect(shot.age).toBe(0);
  h.hits.length = 0;
  h.time += .1;
  stepWaterShot(shot, h, true, false);
  expect(shot.target.x).toBe(3);
  expect(shot.age).toBeCloseTo(.1);
  h.time++;
  stepWaterShot(shot, h, true, false);
  expect(shot.aim).toBe(0);
});

it("cancels a missed shot without a splash and respects reduced motion", () => {
  const h = createHunt(), shot = createWaterShot();
  h.monsters[0].hp = 5;
  h.pet = { id: 0, due: .04 };
  stepWaterShot(shot, h, true, true);
  expect(shot.recoil).toBe(0);
  h.pet = null;
  stepWaterShot(shot, h, true, true);
  expect(shot.age).toBe(Infinity);
  expect(shot.aim).toBe(0);
});
