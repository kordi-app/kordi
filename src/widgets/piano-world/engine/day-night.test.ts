import { expect, it } from "vitest";
import { WORLD_DAY } from "../world-clock";
import { skyAt } from "./day-night";

it("the keep shares sunrise and night with the island and keeps its raking light above the horizon", () => {
  for (let tick = 0; tick < 96; tick++) {
    const ms = (WORLD_DAY * tick) / 96;
    const island = skyAt(ms);
    const keep = skyAt(ms, "citadel");
    expect(keep.night).toBe(island.night);
    expect(keep.elevation).toBe(island.elevation);
    expect(Math.hypot(...keep.lightDir)).toBeCloseTo(1, 6);
    expect(keep.lightDir[1]).toBeGreaterThan(0);
    expect(keep.lightDir[1]).toBeLessThan(island.lightDir[1]);
  }
});

it("keeps the sea haze local to the citadel across a day and a night", () => {
  const noon = (12.5 / 24) * WORLD_DAY;
  expect(skyAt(noon, "citadel").background).not.toBe(skyAt(noon).background);
  expect(skyAt(0, "citadel").background).not.toBe(skyAt(noon, "citadel").background);
  expect(skyAt(noon).background).toBe("#f2f8fb");
  expect(skyAt(0).background).toBe("#0d1330");
});
