import { beforeEach, expect, it } from "vitest";
import { oceanShadowPose, shadowSpecies, visibleSchool } from "../fishing-water";
import { LOOKOUT, SUMMIT } from "./falls-trail";
import { isFishingWater, streamFishingTargetAt } from "./hall-shore";
import { groundAt } from "./physics";
import { REGIONS } from "./regions";
import { enterSummit, FOREST_STEPS, GATE, PIANO, PIANO_KEYS, SCORE, stepSummit, summit } from "./summit";
import { SPRING } from "./summit-water";
import { terrainBlocked } from "./terrain";
import { TERRAINS } from "./terrains";

beforeEach(() => enterSummit(false, false));

it("plays an octave including accidentals on the same MIDI channel as the plaza", () => {
  const notes = PIANO_KEYS.map((key) => {
    const floor = groundAt(REGIONS.hall, key.x, key.black ? key.z : key.z + 0.78, key.top);
    expect(floor.black).toBe(key.black);
    return floor.midi;
  });
  expect(notes.sort()).toEqual(Array.from({ length: 13 }, (_, i) => 60 + i));
});

it("reveals the score, ignores held keys, recovers from mistakes and restores the path", () => {
  const closed = () => terrainBlocked(TERRAINS.island, GATE.x, GATE.z, SUMMIT);
  const step = FOREST_STEPS[0].steps[12];
  const tread = () => groundAt(REGIONS.hall, step.x, step.z, step.top - 0.15).height;
  const play = (midi: number) => stepSummit({ ...PIANO, y: SUMMIT + 0.13 }, true, midi);
  expect(closed()).toBe(true);
  expect(tread()).toBe(0);
  expect(stepSummit({ ...LOOKOUT, y: LOOKOUT.top }, true, null)).toBe("score");
  play(60);
  play(60);
  play(62);
  play(65);
  expect(summit.matched).toBe(0);
  play(60);
  stepSummit({ x: 0, y: 0, z: 0 }, true, 62);
  expect(summit.matched).toBe(0);
  expect(SCORE.map(play).at(-1)).toBe("open");
  expect(closed()).toBe(false);
  expect(tread()).toBe(step.top);
  enterSummit(false, true);
  expect(closed()).toBe(false);
  expect(summit.found).toBe(true);
  expect(SCORE.map(play)).not.toContain("open");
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
