import { expect, it } from "vitest";
import { worldTime, weatherAt, feedingFactor, worldDaylight, WORLD_DAY } from "./world-clock";
import { fishingDay, fishPeriod } from "./lib/fishing-catalog";
import { swimRange, schoolRevision, schoolHour, shadowSpecies, pursuit, schoolNear, oceanShadowPose } from "./fishing-water";
import { isFishingWater } from "./engine/hall-shore";
import { specimen, updateRecord } from "./lib/fish-record";

it("uses six real hours for sky and fishing but keeps the real KST reward date", () => {
  const midnight = Date.UTC(2026, 11, 8, 0);
  expect(worldTime(midnight + WORLD_DAY)).toBe("00:00");
  const dawn = midnight + 90 * 60000, dusk = midnight + 285 * 60000;
  expect(worldTime(dawn)).toBe("06:00");
  expect(worldTime(dusk)).toBe("19:00");
  expect([dawn - 1, dawn, dusk - 1, dusk].map(worldDaylight)).toEqual([false, true, true, false]);
  expect(fishingDay(midnight + WORLD_DAY)).toBe(fishingDay(midnight));
  expect(fishingDay(midnight + 15 * 3600000)).toBe(fishingDay(midnight) + 1);
});

it("stages departures across dusk, retaining every all-day resident", () => {
  const dusk = 285 * 60000;
  let stillDay = 0, changed = 0;
  for (let cellX = -30; cellX <= 30; cellX++) {
    const cell = { cellX, cellZ: 17 };
    const draw = (delta: number) => shadowSpecies("front", cell, dusk + delta);
    const resident = draw(-1);
    expect(draw(0)).toBe(resident);
    if (fishPeriod(resident) === "any") expect(draw(300000)).toBe(resident);
    else if (draw(150000) === resident) stillDay++;
    else changed++;
    expect(fishPeriod(draw(300000))).not.toBe("day");
    expect(schoolHour(cellX, 17, 3599999)).toBeLessThanOrEqual(1);
  }
  expect(stillDay).toBeGreaterThan(0);
  expect(changed).toBeGreaterThan(0);
});

it("uses weather to modify feeding range without speeding up the reel", () => {
  expect([0, 1, 2, 4].map(slot => weatherAt(slot * 900000))).toEqual(["clear", "wind", "rain", "fog"]);
  expect(feedingFactor("trout", "insect", 1800000)).toBe(1.3);
  expect(feedingFactor("minnow", "insect", 1800000)).toBe(1.15);
  expect(feedingFactor("cod", "bottom", 3600000)).toBe(1.12);
  expect(feedingFactor("smelt", "plankton", 900000)).toBe(1.15);
});

it("keeps separate personal records and rare colors across ordinary catches", () => {
  const trout = specimen("trout", "12:1", 1800432000000);
  expect(trout).toMatchObject({ mm: 451, grams: 1230, color: "gold" });
  const next = updateRecord(updateRecord(undefined, trout), { mm: 460, grams: 1100, color: "normal", at: trout.at + WORLD_DAY });
  expect(next.longest.mm).toBe(460);
  expect(next.heaviest).toEqual(trout);
  expect(next.rare).toEqual(trout);
});

it("delays prey flight and keeps hunting and fleeing fish in their own water", () => {
  const chase = { x: 1, z: 0, phase: 0, fleeing: false };
  expect(pursuit(chase, 1800)).toBeCloseTo(1);
  expect(pursuit({ ...chase, fleeing: true }, 2060)).toBeCloseTo(1);
  const roles = new Set<boolean>();
  for (let hour = 0; hour < 24; hour++) {
    const at = hour * 3600000;
    for (const home of schoolNear("north", { x: 16, z: -87 }, 16, at, isFishingWater.bind(null, false))) {
      if (!home.chase) continue;
      roles.add(home.chase.fleeing);
      for (let step = 0; step < 12000; step += 500) {
        const pose = oceanShadowPose(home, at + step, home.water, { x: 0, z: 0, facing: 0 });
        expect(home.water(pose)).toBe(true);
        expect(Math.hypot(pose.x - home.x, pose.z - home.z)).toBeLessThanOrEqual(swimRange(home.species, home.chase));
      }
    }
  }
  expect(roles.size).toBe(2);
});

it("keeps the cached school identical to casting throughout a whole world day", () => {
  const cell = { cellX: 3, cellZ: 13 };
  for (let at = 0; at < WORLD_DAY; at += 5000) {
    const cached = schoolRevision(at);
    expect(shadowSpecies("front", cell, cached)).toBe(shadowSpecies("front", cell, at));
    expect(schoolHour(3, 13, cached)).toBe(schoolHour(3, 13, at));
  }
});

it("spaces two 15-minute showers nine and ten hours apart on the world clock", () => {
  const rain = Array.from({ length: 38 }, (_, slot) => slot)
    .filter(slot => weatherAt(slot * 900000) === "rain");
  expect(rain).toEqual([2, 11, 21, 30]);
});
