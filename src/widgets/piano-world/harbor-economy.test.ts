import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import economy from "@/shared/config/world-economy.json";
import { emptyFishingLedger, applyFishing, basketValue, type FishingSite } from "./lib/neon-fishing";
import { oceanShadowPose, schoolNear } from "./fishing-water";
import { hallFishingTargetAt, isFishingWater, streamFishingTargetAt } from "./engine/hall-shore";
import { HALL_FRONT_PIER, HALL_PIER } from "./engine/hall-pier";

const server = resolve(process.env.KORDI_SERVER_DIR ?? "../server");
it.skipIf(!process.env.KORDI_SERVER_DIR && !existsSync(server))("shows the same prices and quantities as the account server", () => {
  expect(economy).toEqual(JSON.parse(readFileSync(resolve(server, "src/main/resources/world-economy.json"), "utf8")));
});

const piers = { front: HALL_FRONT_PIER, north: HALL_PIER, stream: { x: 49, z: 0 } };
const sessionLength = 10 * 60_000;
const sessions = 96;

// One player stays at the pier with basic tackle. Income is the value they could sell after ten minutes.
function session(site: FishingSite, index: number, practiced: boolean) {
  const stand = piers[site];
  const creek = site === "stream";
  const water = (p: { x: number; z: number }) => isFishingWater(creek, p);
  let seed = 43111 + index;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const start = Date.UTC(2026, 11, 1, index);
  const end = start + sessionLength;
  let now = start;
  let ledger = emptyFishingLedger();
  while (now < end) {
    // Pick from the visible shadows with a legal landing marker, as in the browser playtest.
    const homes = schoolNear(site, stand, 10, now, water, undefined, ledger.replacements);
    const targets = homes.flatMap(home => {
      if ((ledger.shy[home.key] ?? 0) > now) return [];
      const pose = oceanShadowPose(home, now, home.water, { x: 0, z: 0, facing: 0 });
      // Leave room for the fish to swim forward during the 860 ms cast.
      const target = { x: pose.x + 1.2 * Math.sin(pose.facing), z: pose.z + 1.2 * Math.cos(pose.facing) };
      const valid = creek ? streamFishingTargetAt(stand.x, .5, stand.z, target) : hallFishingTargetAt(stand.x, stand.z, target);
      return valid && home.water(target) ? [target] : [];
    });
    if (!targets.length) {
      now += 1800;
      continue;
    }
    const target = targets[Math.floor(random() * targets.length)];
    const id = String(now);
    ledger = applyFishing(ledger, {
      type: "cast", id, site, at: now, hunt: true, target, localWater: water, waitRoll: 0, fishRoll: 0,
    }, random).ledger;
    const cast = ledger.cast!;
    now = cast.bite + (practiced ? 360 : Math.round(500 + random() * 1200));
    if (now > end) break;
    ledger = applyFishing(ledger, { type: "reel", id, site, at: now }).ledger;
    now += practiced ? 3100 : 6200;
  }
  return basketValue(ledger);
}

// Report each site and skill level separately so all 96 sessions in a
// scenario have their own test budget, even on a shared CI runner.
for (const site of ["stream", "north", "front"] as const) {
  for (const practiced of [false, true]) {
    const skill = practiced ? "practiced" : "learning";
    it(`keeps early cosmetics attainable and signature items out of reach at ${site} (${skill})`, { timeout: 30_000 }, () => {
      const incomes = Array.from({ length: sessions }, (_, index) => session(site, index, practiced)).sort((a, b) => a - b);
      const mid = incomes.length / 2;
      const median = (incomes[mid - 1] + incomes[mid]) / 2;
      const mean = incomes.reduce((total, income) => total + income, 0) / sessions;
      if (process.env.KORDI_ECONOMY_REPORT) process.stdout.write(`${site} ${skill} mean=${mean.toFixed(1)} median=${median}\n`);
      expect(median).toBeGreaterThan(0);
      expect(economy.garment["tide-sailor"]).toBeLessThanOrEqual(median);
      expect(economy.garment["aurora-mantle"]).toBeGreaterThan(incomes.at(-1)!);
    });
  }
}
