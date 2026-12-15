import { expect, it } from "vitest";
import { oceanShadowPose, shadowSpecies, visibleSchool } from "../fishing-water";
import { SUMMIT } from "./falls-trail";
import { isFishingWater, streamFishingTargetAt } from "./hall-shore";
import { groundAt } from "./physics";
import { REGIONS } from "./regions";
import { FOREST_STEPS, LANDING, TERRACES } from "./summit";
import { inSpring, SPRING, SPRING_STONES } from "./summit-water";
import { terrainBlocked } from "./terrain";
import { TERRAINS } from "./terrains";

it("keeps the boardwalk level and the forest stairs open from the first visit", () => {
  for (let x = -80; x >= LANDING.x; x -= 0.25) {
    const floor = groundAt(REGIONS.hall, x, -46.25, SUMMIT);
    expect(floor.height).toBe(SUMMIT);
    expect(floor.midi).toBeNull();
  }
  expect(terrainBlocked(TERRAINS.island, LANDING.x, -42.58, SUMMIT)).toBe(false);
  for (const flight of FOREST_STEPS) {
    for (const step of flight.steps) {
      // Approach from one riser below so the foot radius cannot select the next higher tread.
      expect(groundAt(REGIONS.hall, step.x, step.z, step.top - 0.25).height).toBeCloseTo(step.top);
    }
  }
});

it("keeps the forest stair turn open with a guardrail on its west edge and no side platform", () => {
  const [turn] = TERRACES;
  const west = turn.x - turn.w / 2;
  expect(terrainBlocked(TERRAINS.island, turn.x, turn.z, turn.top)).toBe(false);
  expect(terrainBlocked(TERRAINS.island, west, turn.z, turn.top)).toBe(true);
  for (let x = -95; x <= west - 0.5; x += 0.25) {
    expect(groundAt(REGIONS.hall, x, turn.z, turn.top + 1).height).toBeLessThan(turn.top);
  }
});

it("matches the server school and keeps every home within reach from the lookout bank", () => {
  const at = 1796781600000;
  const bank = { x: SPRING.x, z: -46.25 };
  const school = visibleSchool("stream", bank, at);
  expect(school.map((f) => f.key).sort()).toEqual(["-19:-13", "-20:-13", "-20:-14"]);
  expect(isFishingWater(true, SPRING)).toBe(true);
  expect(isFishingWater(false, SPRING)).toBe(false);
  expect(streamFishingTargetAt(bank.x, 0, bank.z, SPRING)).toBeNull();
  expect(streamFishingTargetAt(bank.x, SUMMIT, bank.z, { x: bank.x, z: -47.8 })).toBeNull();
  const fish = new Set<string>();
  for (const home of school) {
    for (let i = 0; i < 100; i++) {
      const point = oceanShadowPose(home, at + 1000 * i, home.water, { x: 0, z: 0, facing: 0 });
      expect(isFishingWater(true, point)).toBe(true);
      expect(streamFishingTargetAt(bank.x, SUMMIT, bank.z, point)).toBeTruthy();
      fish.add(shadowSpecies("stream", home, at, i));
    }
  }
  expect([...fish].sort()).toEqual(["bellTrout", "lenok", "trout"]);
});

it("leaves room for the full body and tail between the swim path, rock rim and pier", () => {
  // Even the largest lenok shadow (598 mm) fits a 1.2 m radius while turning.
  for (let i = 0; i < 360; i++) {
    const a = i * Math.PI / 180;
    const x = SPRING.x + SPRING.swimRx * Math.cos(a);
    const z = SPRING.z + SPRING.swimRz * Math.sin(a);
    expect(z + 1.2).toBeLessThan(-47.85);
    for (const stone of SPRING_STONES) {
      expect(Math.hypot(stone.x - x, stone.z - z) - stone.size).toBeGreaterThan(1.2);
    }
  }
  expect(inSpring({ x: SPRING.x, z: -54.83 })).toBe(false);
  expect(groundAt(REGIONS.hall, SPRING.x, SPRING.z, 17).height).toBeCloseTo(SPRING.level - .18);
  for (const stone of SPRING_STONES) {
    expect(groundAt(REGIONS.hall, stone.x, stone.z, 18).height).toBeGreaterThan(SPRING.level);
  }
});
