import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { oceanShadowPose, schoolNear, shadowAtCell } from "../fishing-water";
import { FISH, COLLECTION_BY_SITE, SPECIES, type Fish } from "./fishing-catalog";
import { feedingPose } from "./feeding-motion";
import { isObservation } from "./fishing-encounter";
import catalog from "./fishing-encounters.json";
import { applyFishing, emptyFishingLedger } from "./neon-fishing";

const server = resolve(process.env.KORDI_SERVER_DIR ?? "../server", "src/main/resources/fishing-encounters.json");

it.skipIf(!existsSync(server))("loads identical encounter rules for members and guests", () => {
  expect(catalog).toEqual(JSON.parse(readFileSync(server, "utf8")));
});

const special = {
  swordfish: [45, 90], hammerhead: [47, 90], oarfish: [55, 120], mantaRay: [54, 120],
  sailfish: [59, 150], coelacanth: [68, 180], whaleShark: [68, 180],
} as const;

it("pays the new special prices while preserving the original base weights", () => {
  expect(Object.keys(special).sort()).toEqual(SPECIES.filter(id => catalog.species[id].grade === 4).sort());
  for (const fish of SPECIES) {
    const change = special[fish as keyof typeof special];
    const originalPrice = change ? change[0] : FISH[fish].price;
    const weight = .9 ** Math.min(30, originalPrice) * .95 ** Math.max(0, originalPrice - 30);
    expect(catalog.species[fish].weight).toBeCloseTo(weight, 9);
    if (change) expect(FISH[fish].price).toBe(change[1]);
  }
});

it("discovers, reels, records and trades one of each of the 82 species with basic tackle", () => {
  const seen = new Set<Fish>();
  for (const site of ["north", "front", "stream"] as const) {
    const local = new Set<Fish>(COLLECTION_BY_SITE[site]);
    const water = () => true;
    const z = site === "front" ? 55 : -85;
    const spots = site === "stream" ? [{ x: 49, z: 0 }, { x: -76.8, z: -46.25 }] : [-75, -45, -15, 15, 45, 75].map(x => ({ x, z }));
    for (let hour = 0; hour < 48 && local.size; hour++) {
      const at = Date.UTC(2026, 11, 8, hour);
      for (const point of spots) {
        for (const home of schoolNear(site, point, 16, at, water)) {
          const fish = home.species;
          if (!local.has(fish)) continue;
          const pose = oceanShadowPose(home, at + catalog.splashMs, home.water, { x: 0, z: 0, facing: 0 });
          const target = { x: pose.x + .12 * Math.sin(pose.facing), z: pose.z + .12 * Math.cos(pose.facing) };
          const cast = applyFishing(emptyFishingLedger(), {
            type: "cast", at, id: home.key, site, hunt: true, localWater: water, target, waitRoll: 0, fishRoll: 0,
          }, () => .6).ledger;
          if (cast.cast?.shadow !== home.key) continue;
          expect(cast.cast.encounter!.notice).toBeGreaterThan(catalog.splashMs);
          const turn = oceanShadowPose(home, at + cast.cast.encounter!.notice, home.water, { x: 0, z: 0, facing: 0 });
          expect(cast.cast.lure).toEqual({ x: turn.x, z: turn.z });
          expect(cast.cast.encounter?.outcome).toBe(isObservation(fish) ? "observe" : "bite");
          const taps = cast.cast.encounter!.taps;
          expect(taps.length).toBeGreaterThanOrEqual(FISH[fish].minTaps);
          for (let i = 1; i < taps.length; i++) expect(taps[i - 1] - taps[i]).toBeGreaterThanOrEqual(220);
          const reel = { type: "reel", site, at: cast.cast.bite, id: home.key } as const;
          const landing = applyFishing(cast, reel);
          expect(landing.ledger.discovered[fish]).toBe(1);
          expect(landing.ledger.basket[fish]).toBe(1);
          expect(applyFishing(landing.ledger, reel).receipt?.type).toBe("stale");
          expect(applyFishing(landing.ledger, { type: "sell" }).ledger.coins).toBe(FISH[fish].price);
          local.delete(fish);
          seen.add(fish);
        }
      }
    }
  }
  expect([...seen].sort()).toEqual([...SPECIES].sort());
});

it("lets a fish steal twice and then guarantees its next genuine bite at that shore", () => {
  const site = "stream", at = 1796699700000;
  const water = () => true;
  const [home] = schoolNear(site, shadowAtCell(12, 1)!, .01, at, water);
  function ahead(time: number) {
    const pose = oceanShadowPose(home, time + catalog.splashMs, home.water, { x: 0, z: 0, facing: 0 });
    return { x: pose.x + .8 * Math.sin(pose.facing), z: pose.z + .8 * Math.cos(pose.facing) };
  }
  const target = ahead(at);
  const cast = { type: "cast", id: "first", at, site, hunt: true, localWater: water, target, waitRoll: 0, fishRoll: 0 } as const;
  const start = { ...emptyFishingLedger(), baitLosses: { stream: 1 } };
  const line = applyFishing(start, cast, () => .01).ledger;
  expect(line.cast?.encounter?.outcome).toBe("stolen");
  expect(line.cast?.encounter?.taps.length).toBeGreaterThan(0);
  const loss = applyFishing(line, { type: "reel", id: "first", site, at: line.cast!.bite });
  expect(loss.receipt?.type).toBe("stolen");
  expect(loss.ledger.baitLosses?.stream).toBe(2);
  const early = applyFishing(line, { type: "reel", id: "first", site, at: line.cast!.bite - 1 });
  expect(early.ledger.baitLosses?.stream).toBe(1);
  // Follow the same fish after its cooldown.
  const next = applyFishing(loss.ledger, { ...cast, at: at + 192000, target: ahead(at + 192000), id: "second" }, () => .01).ledger;
  expect(next.cast?.encounter?.outcome).toBe("bite");
  const caught = applyFishing(next, { type: "reel", site, id: "second", at: next.cast!.bite });
  expect(caught.ledger.baitLosses?.stream).toBe(0);
});

it("returns circling fish to the hook and synchronizes pecks and sideways pulls with taps", () => {
  for (const fish of ["dogfish", "hammerhead", "blueTang", "mantaRay"] as const) {
    const motion = FISH[fish].motion;
    expect(feedingPose(motion, .5, 0).side).toBeGreaterThan(.8);
    expect(feedingPose(motion, 1, 0).side).toBeCloseTo(0);
    expect(feedingPose(motion, 1, 0).forward).toBeCloseTo(0);
  }
  for (const fish of ["pufferfish", "triggerfish"] as const) {
    expect(FISH[fish].minTaps).toBe(2);
    expect(feedingPose(FISH[fish].motion, .5, 0).forward).toBeLessThan(0);
    expect(feedingPose(FISH[fish].motion, .5, 1).forward).toBeCloseTo(0);
  }
  expect(feedingPose(FISH.crayfish.motion, .5, 1).side).toBeGreaterThan(0);
});
