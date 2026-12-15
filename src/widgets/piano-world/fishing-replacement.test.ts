import { expect, it } from "vitest";
import { fishingHabitat, isFishingWater } from "./engine/hall-shore";
import { oceanShadowPose, schoolNear, shadowAtCell, visibleSchool } from "./fishing-water";
import { specimen } from "./lib/fish-record";
import { planEncounter, SPLASH_MS } from "./lib/fishing-encounter";
import { applyFishing, emptyFishingLedger, readFishingLedger, type FishingLedger } from "./lib/neon-fishing";
import { selectWorldHarbor } from "./lib/world-harbor-view";

// The same front-pier fixtures run through the account API in HarborReplacementTest.
const goldTime = 1768357800000;
const water = (point: { x: number; z: number }) => isFishingWater(false, point);
const ordinary = () => .6;

it("matches the member's minnow encounter when the right food prevents theft", () => {
  const plan = (food: "basic" | "insect") => planEncounter("stream", { x: 49.63, z: 6.17 }, 1797991986925,
    food, false, {}, 0, false, p => isFishingWater(true, p), () => .01);
  const basic = plan("basic");
  expect(basic.encounter).toMatchObject({ fish: "minnow", outcome: "stolen" });
  const matched = plan("insect");
  expect(matched.shadow).toBe(basic.shadow);
  expect(matched.encounter.outcome).toBe("bite");
  expect(matched.end).toBeGreaterThan(matched.bite);
});

it.each([
  ["stream", 49, 5, 36_000],
  ["stream", -76.8, -51.5, 48_000],
  ["north", 16, -85, 48_000],
  ["front", -2, 58, 48_000],
] as const)("matches the expired preview and ledger cooldown at %s (%d, %d)", (site, x, z, ms) => {
  const end = goldTime + 5000;
  const cast = { site, id: "line", shadow: "12:1", target: { x, z }, bite: end - 900, end, fish: "minnow" as const };
  const ledger = { ...emptyFishingLedger(), cast };
  expect(selectWorldHarbor(ledger)?.collection.expired?.shy[cast.shadow]).toBe(end + ms);
  for (const at of [cast.bite - 1, cast.bite, end + 1]) {
    const saved = applyFishing(ledger, { type: "reel", site, at, id: cast.id }).ledger;
    expect(saved.shy[cast.shadow]).toBe(at + ms);
  }
  const late = applyFishing(ledger, { type: "reel", site, at: end + ms, id: cast.id });
  expect(late.ledger.shy[cast.shadow]).toBeUndefined();
});

function hook(ledger: FishingLedger, x: number, z: number, at: number) {
  const [home] = schoolNear("front", shadowAtCell(x, z)!, .01, at, water, undefined, ledger.replacements);
  const pose = oceanShadowPose(home, at + SPLASH_MS, home.water, { x: 0, z: 0, facing: 0 });
  const target = { x: pose.x + .12 * Math.sin(pose.facing), z: pose.z + .12 * Math.cos(pose.facing) };
  const action = { site: "front", id: String(at), habitat: fishingHabitat(false, target), localWater: water } as const;
  const line = applyFishing(ledger, {
    ...action, type: "cast", at, target, live: true, hunt: true, waitRoll: 0, fishRoll: 0,
  }, ordinary).ledger;
  return applyFishing(line, { ...action, type: "search", at: at + SPLASH_MS }, ordinary).ledger;
}

it.each(["caught", "early", "late", "stolen", "retracted"])("redraws the gold tang's cell after %s", outcome => {
  const ledger = hook(emptyFishingLedger(), -3, 14, goldTime);
  const line = ledger.cast!;
  expect(line.fish).toBe("yellowTang");
  if (outcome === "stolen") line.encounter!.outcome = "stolen";
  const at = outcome === "early" ? line.bite - 1 : outcome === "late" ? line.end + 1 : line.bite + 100;
  const action = { type: outcome === "retracted" ? "retract" : "reel", id: line.id, site: "front", at } as const;
  const next = applyFishing(ledger, action);
  expect(next.receipt?.type).toBe(outcome);
  if (outcome === "caught") expect(next.ledger.records?.yellowTang?.last.color).toBe("gold");
  else {
    expect(next.ledger.records).toBeUndefined();
    expect(next.ledger.basket.yellowTang).toBe(0);
  }
  expect(applyFishing(next.ledger, action).ledger).toBe(next.ledger);
  const saved = readFishingLedger(JSON.parse(JSON.stringify(next.ledger)));
  expect(saved.replacements).toEqual({ "-3:14": { hour: 491210, generation: 1 } });
  expect(saved.shy["-3:14"]).toBe(at + 48000);
  expect(hook(saved, -3, 14, at + 30000).cast?.shadow).not.toBe("-3:14");
  const shown = visibleSchool("front", { x: -2.5, z: 52 }, at + 49000, true, saved.replacements);
  const replacement = shown.find(fish => fish.key === "-3:14")!;
  expect(replacement.species).toBe("royalGramma");
  const second = hook(saved, -3, 14, at + 49000);
  expect(second.cast?.shadow).toBe(replacement.key);
  expect(second.cast?.encounter?.generation).toBe(1);
  const result = applyFishing(second, { ...action, type: "reel", id: second.cast!.id, at: second.cast!.bite });
  expect(result.ledger.records?.royalGramma?.last).toEqual(
    specimen(replacement.species, replacement.key, second.cast!.school!, replacement.generation));
  expect(result.ledger.records?.royalGramma?.last).toMatchObject({ mm: 60, grams: 4 });
  expect(result.ledger.replacements[replacement.key].generation).toBe(2);
  const refreshed = visibleSchool("front", { x: -2.5, z: 52 }, at + 3600000, true, saved.replacements);
  expect(refreshed.every(fish => fish.generation === 0)).toBe(true);
});

it.each([
  [-3, 15, 1767421800000, "hammerhead", "parrotfish"],
  [0, 14, 1767717000000, "mantaRay", "parrotfish"],
  [0, 14, 1767231000000, "needlefish", "needlefish"],
] as const)("keeps the natural odds when a line times out at %i,%i at %i", (x, z, at, first, next) => {
  const ledger = hook(emptyFishingLedger(), x, z, at);
  const cast = ledger.cast!;
  const key = cast.shadow!;
  expect(cast.fish).toBe(first);
  const view = selectWorldHarbor(ledger)!.collection;
  expect(view.expired!.shy[key]).toBe(cast.end + 48000);
  const spot = shadowAtCell(x, z)!;
  const replacement = schoolNear("front", spot, .01, at + 60000, water, undefined, view.expired!.replacements)[0];
  expect(replacement.species).toBe(next);
  expect(replacement.generation).toBe(1);
  expect(specimen(next, key, at, 1)).not.toEqual(specimen(first, key, at));
  expect(ledger.replacements).toEqual({});
  const recast = applyFishing(ledger, { type: "cast", site: "front", id: "other", at: at + 60000, fishRoll: 0, waitRoll: 0 }).ledger;
  expect(recast.shy).toEqual({});
  expect(recast.replacements).toEqual(view.expired!.replacements);
  expect(recast.records).toBeUndefined();
});

it("preserves old saves and does not replace a fish on an empty cast", () => {
  const legacy = readFishingLedger({ coins: 0, upgraded: false, basket: {}, cast: null });
  const cast = applyFishing(legacy, { type: "cast", site: "front", id: "dry", at: goldTime, target: { x: 0, z: 55 },
    hunt: true, localWater: () => false, fishRoll: 0, waitRoll: 0 }).ledger;
  expect(cast.cast?.dry).toBe(true);
  const end = applyFishing(cast, { type: "retract", site: "front", id: "dry", at: goldTime + 1000 }).ledger;
  expect(end.replacements).toEqual({});
  expect(end.shy).toEqual({});
});
