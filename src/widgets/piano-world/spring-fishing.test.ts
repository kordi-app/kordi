import { assert, expect, it } from "vitest";
import { SUMMIT } from "./engine/falls-trail";
import { isFishingWater, streamFishingTargetAt } from "./engine/hall-shore";
import { SPRING } from "./engine/summit-water";
import { oceanShadowPose, shadowSpecies, visibleSchool } from "./fishing-water";
import { SPLASH_MS } from "./lib/fishing-encounter";
import { SPRING_FISH, applyFishing, emptyFishingLedger, readFishingLedger } from "./lib/neon-fishing";

// The 17 Dec playtest drew only trout and lenok from all three homes twice.
const playtest = Date.parse("2026-12-17T12:28:00+09:00");
const lookout = { x: SPRING.x, z: -46.25 };

it("offers all three pond species across the three homes and their first replacements", () => {
  const homes = visibleSchool("stream", lookout, playtest);
  for (const month of [0, 6]) {
    for (let hour = 0; hour < 48; hour++) {
      const at = Date.UTC(2026, month, 1, hour, 15);
      for (const first of [0, 2, 4]) {
        const draws = homes.flatMap(home => [first, first + 1].map(g => shadowSpecies("stream", home, at, g)));
        expect(new Set(draws)).toEqual(new Set(SPRING_FISH));
      }
    }
  }
});

it("can hook the visible bell trout and keep its discovery on reload", () => {
  const at = playtest;
  const home = visibleSchool("stream", lookout, at).find(f => f.species === "bellTrout");
  assert.isDefined(home);
  expect(home.key).toBe("-20:-13");
  const pose = oceanShadowPose(home, at + SPLASH_MS, home.water, { x: 0, z: 0, facing: 0 });
  const target = { x: pose.x + .8 * Math.sin(pose.facing), z: pose.z + .8 * Math.cos(pose.facing) };
  expect(streamFishingTargetAt(lookout.x, SUMMIT, lookout.z, target)).toBeTruthy();
  const line = { site: "stream", id: "pond" } as const;
  const start = applyFishing(emptyFishingLedger(), { type: "equipFood", item: "insect" }).ledger;
  const cast = applyFishing(start, { ...line, type: "cast", at, target, hunt: true, live: true, waitRoll: 0, fishRoll: 0 }).ledger;
  const bite = applyFishing(cast, { ...line, type: "search", at: at + SPLASH_MS, habitat: "riffle",
    localWater: point => isFishingWater(true, point) }, () => .6).ledger;
  assert.isNotNull(bite.cast);
  expect(bite.cast.shadow).toBe(home.key);
  const reeled = applyFishing(bite, { ...line, type: "reel", at: bite.cast.bite + 300 });
  expect(reeled.receipt).toEqual({ type: "caught", fish: "bellTrout" });
  const saved = readFishingLedger(JSON.parse(JSON.stringify(reeled.ledger)));
  expect(saved.discovered.bellTrout).toBe(1);
  expect(saved.basket.bellTrout).toBe(1);
  expect(saved.records?.bellTrout?.last.mm).toBeGreaterThan(0);
});
