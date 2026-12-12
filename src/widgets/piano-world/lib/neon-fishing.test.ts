import { describe, expect, it } from "vitest";
import { oceanShadowPose, shadowCell, shadowSpecies, schoolNear } from "../fishing-water";
import {
  applyFishing,
  emptyFishingLedger,
  REEL_PRICE,
  REEL_WINDOW,
  FISH,
  FISH_BY_SITE,
  CATCH_CHANCE,
  SPECIES,
  fishAt,
  fishReelWindow,
  catchWeight,
  readFishingLedger,
  type FishingLedger,
} from "./neon-fishing";

const cast = (ledger = emptyFishingLedger(), fishRoll = 0) =>
  applyFishing(ledger, { type: "cast", site: "north", id: "cast-1", at: 10, waitRoll: 0, fishRoll }).ledger;
const reel = (ledger: FishingLedger, at: number, id = "cast-1") =>
  applyFishing(ledger, { type: "reel", site: "north", at, id });

function northRoll(fish: typeof FISH_BY_SITE.north[number]) {
  const first = FISH_BY_SITE.north.indexOf(fish);
  return FISH_BY_SITE.north.slice(0, first).reduce((sum, id) => sum + CATCH_CHANCE[id], 0)
    + CATCH_CHANCE[fish] / 2;
}

describe("neon fishing", () => {
  it.each([
    "smelt", "wrasse", "amberjack", "coelacanth",
  ] as const)("can land %s only once per cast", (fish) => {
    const waiting = cast(emptyFishingLedger(), northRoll(fish));
    expect(reel(waiting, 5010, "old").ledger).toBe(waiting);
    const landed = reel(waiting, 5010);
    expect(landed.ledger.basket[fish]).toBe(1);
    expect(reel(landed.ledger, 5011).ledger).toBe(landed.ledger);
  });
  it("shortens the response window for rare fish without an extra roll", () => {
    const waiting = cast(emptyFishingLedger(), northRoll("coelacanth"));
    expect(waiting.cast?.fish).toBe("coelacanth");
    const { bite, end } = waiting.cast!;
    expect(end - bite).toBe(780);
    expect(fishReelWindow("coelacanth", true)).toBe(1580);
    expect(reel(waiting, end).receipt).toEqual({ type: "caught", fish: "coelacanth" });
    expect(reel(waiting, end + 1).receipt).toEqual({ type: "late" });
  });
  it("misses both early and late reels and rejects replacing a live cast", () => {
    const waiting = cast();
    expect(cast(waiting)).toBe(waiting);
    expect(reel(waiting, 5009).receipt).toEqual({ type: "early" });
    expect(reel(waiting, waiting.cast!.end + 1).receipt).toEqual({ type: "late" });
  });
  it("pays a dispatch bonus once, including on saves made before the bonus existed", () => {
    const first = applyFishing(emptyFishingLedger(), { type: "dispatchBonus" });
    expect(first.receipt).toEqual({ type: "dispatchPaid", coins: 6 });
    expect(first.ledger.coins).toBe(6);
    const next = applyFishing(first.ledger, { type: "dispatchBonus" });
    expect(next.receipt).toEqual({ type: "dispatchClaimed" });
    expect(next.ledger).toBe(first.ledger);
  });
  it("sells the actual basket, then buys a permanent longer reel window only once", () => {
    const ledger = readFishingLedger({ ...emptyFishingLedger(), basket: { smelt: 100, wrasse: 1, amberjack: 0 } });
    expect(applyFishing(ledger, { type: "upgrade" }).ledger).toBe(ledger);
    const sold = applyFishing(ledger, { type: "sell" }).ledger;
    expect(sold.coins).toBe(610);
    expect(applyFishing(sold, { type: "sell" }).ledger).toBe(sold);
    const upgraded = applyFishing(sold, { type: "upgrade" }).ledger;
    expect(upgraded.coins).toBe(610 - REEL_PRICE);
    expect(applyFishing(upgraded, { type: "upgrade" }).ledger).toBe(upgraded);
    const next = cast(upgraded).cast!;
    expect(next.end - next.bite).toBe(REEL_WINDOW.upgraded);
    expect(next.end - next.bite).toBeGreaterThan(REEL_WINDOW.standard);
  });
});

describe("the Grand Hall fishing grounds", () => {
  it("offers disjoint and reachable catches at each fishing spot", () => {
    expect(new Set(SPECIES).size).toBe(51);
    for (const site of ["front", "north", "stream"] as const) {
      const rolled = Array.from({ length: 8_192 }, (_, i) => fishAt(site, (i + 0.5) / 8_192));
      expect(new Set(rolled)).toEqual(new Set(FISH_BY_SITE[site]));
      expect(new Set(rolled).size).toBe(site === "stream" ? 7 : 22);
    }
  });
  it("restores three-species saves without losing currency, gear, or a live northern cast", () => {
    const legacy = readFishingLedger({
      coins: 22,
      upgraded: true,
      dispatchPaid: true,
      basket: { smelt: 2, wrasse: 1, amberjack: 1 },
      cast: { id: "v1", fish: "wrasse", bite: 30, end: 100 },
    });
    expect(legacy.basket.blueTang).toBe(0);
    expect(legacy.cast?.site).toBe("north");
    expect(legacy.dispatchPaid).toBe(true);
    const caught = applyFishing(legacy, { type: "reel", id: "v1", site: "north", at: 50 });
    const sale = applyFishing(caught.ledger, { type: "sell" });
    expect(sale.ledger.coins).toBe(22 + 2 * 6 + 2 * 10 + 16);
    expect(sale.ledger.upgraded).toBe(true);
  });
  it.each(["front", "north"] as const)("protects the active cast from a second cast at %s through the last reel instant", (site) => {
    const first = cast();
    const action = { type: "cast", site, id: "cast-2", waitRoll: 0, fishRoll: 0 } as const;
    for (const at of [20, first.cast!.bite, first.cast!.end]) {
      const blocked = applyFishing(first, { ...action, at });
      expect(blocked.receipt).toEqual({ type: "stale" });
      expect(blocked.ledger).toBe(first);
    }
    const next = applyFishing(first, { ...action, at: first.cast!.end + 1 });
    expect(next.receipt).toEqual({ type: "cast" });
    expect(next.ledger.cast).toMatchObject({ site, id: "cast-2" });
    expect(reel(next.ledger, next.ledger.cast!.bite).ledger).toBe(next.ledger);
  });

  it("allows either shore to cast after landing and never credits the wrong shore or a replay", () => {
    const north = cast();
    expect(applyFishing(north, { type: "reel", site: "front", at: 5010, id: "cast-1" }).ledger).toBe(north);
    const landed = reel(north, 5010);
    const front = applyFishing(landed.ledger, {
      type: "cast", site: "front", at: 5020, id: "cast-2", waitRoll: 0, fishRoll: 0,
    }).ledger;
    expect(front.cast?.fish).toBe("clownfish");
    const action = { type: "reel", site: "front", id: "cast-2", at: 10020 } as const;
    const caught = applyFishing(front, action);
    expect(caught.receipt).toEqual({ type: "caught", fish: "clownfish" });
    expect(applyFishing(caught.ledger, action).ledger).toBe(caught.ledger);
    expect(applyFishing(caught.ledger, { type: "sell" }).ledger.coins).toBe(FISH.smelt.price + FISH.clownfish.price);
  });
});

it("every more valuable fish has lower odds, and each pier's displayed odds match its draws", () => {
  for (const site of ["front", "north", "stream"] as const) {
    for (const cheaper of FISH_BY_SITE[site]) {
      for (const dearer of FISH_BY_SITE[site]) {
        if (FISH[cheaper].price < FISH[dearer].price) {
          expect(CATCH_CHANCE[cheaper]).toBeGreaterThan(CATCH_CHANCE[dearer]);
        }
      }
    }
    let cumulative = 0;
    for (const id of FISH_BY_SITE[site]) {
      expect(fishAt(site, cumulative + 1e-9)).toBe(id);
      cumulative += CATCH_CHANCE[id];
      expect(fishAt(site, cumulative - 1e-9)).toBe(id);
    }
    expect(cumulative).toBeCloseTo(1, 10);
  }
});

it("keeps sale prices higher for rarer coexisting fish in the day and night pools", () => {
  for (const day of [Date.UTC(2026, 11, 8), Date.UTC(2026, 6, 8)]) {
    for (const at of [day + 3 * 3_600_000, day + 6 * 3_600_000]) {
      for (const site of ["front", "north", "stream"] as const) {
        const available = FISH_BY_SITE[site].filter((fish) => catchWeight(fish, at) > 0);
        for (const cheap of available) {
          for (const rare of available) {
            if (FISH[cheap].price < FISH[rare].price) {
              expect(catchWeight(rare, at)).toBeLessThan(catchWeight(cheap, at));
              expect(fishReelWindow(rare, false)).toBeLessThanOrEqual(fishReelWindow(cheap, false));
            }
          }
        }
      }
    }
  }
});

describe("harbor wardrobe", () => {
  it("spends the fish seller’s proceeds once and retains outfits across reads", () => {
    const original = readFishingLedger({ coins: 0, basket: { minnow: 40 }, cast: null, upgraded: true });
    const sold = applyFishing(original, { type: "sell" }).ledger;
    const purchase = { type: "buyFashion", item: "tide-sailor" } as const;
    const dressed = applyFishing(sold, purchase).ledger;
    expect(dressed.coins).toBe(0);
    expect(dressed.wardrobe.owned).toEqual(["tide-sailor"]);
    expect(dressed.wardrobe.look.garment).toBe("tide-sailor");
    expect(applyFishing(dressed, purchase).ledger).toBe(dressed);
    const removed = applyFishing(readFishingLedger(dressed), { type: "removeFashion", slot: "garment" }).ledger;
    expect(removed.wardrobe.look.garment).toBeNull();
    expect(applyFishing(removed, { type: "wearFashion", item: "tide-sailor" }).ledger).toEqual(dressed);
    expect(applyFishing(removed, { type: "wearFashion", item: "aurora-mantle" }).ledger).toBe(removed);
    expect(applyFishing(removed, { type: "buyFashion", item: "aurora-mantle" }).receipt?.type).toBe("poor");
  });
});

describe("habitat fishing and collecting", () => {
  const localWater = ({ x, z }: { x: number; z: number }) => x > 45 && x < 52.2 && z > 2.15 && z < 14;
  const aimed = { type: "cast", site: "stream", id: "new", at: 100, waitRoll: 0, fishRoll: 0,
    target: { x: 52, z: 3 }, hunt: true, localWater } as const;
  it("retracts a dry line without a catch and spends bait on only one cast", () => {
    const empty = applyFishing(emptyFishingLedger(), { ...aimed, localWater: () => false });
    expect(empty.receipt).toEqual({ type: "dry" });
    expect(applyFishing(empty.ledger, { type: "reel", site: "stream", id: "new", at: 5200 }).receipt)
      .toEqual({ type: "retracted" });

    const bought = applyFishing({ ...emptyFishingLedger(), coins: 9 }, { type: "buyBait" }).ledger;
    expect(bought.bait).toBe(3);
    const wet = applyFishing(bought, { ...aimed, localWater: () => false, useBait: true });
    expect(wet.ledger.bait).toBe(2);
    expect(wet.ledger.cast).toMatchObject({ dry: true, encounter: { outcome: "empty" } });
    expect(applyFishing(wet.ledger, { ...aimed, useBait: true }).ledger.bait).toBe(2);
  });

  it("persists equipped food and the chosen school across reloads, including a paid empty cast", () => {
    const equipped = applyFishing(emptyFishingLedger(), { type: "equipFood", item: "plankton" }).ledger;
    const empty = applyFishing({ ...equipped, bait: 1 }, { ...aimed, localWater: () => false, useBait: true }).ledger;
    expect(readFishingLedger(empty)).toMatchObject({ food: "plankton", bait: 0, cast: { encounter: { outcome: "empty" } } });
    expect(empty.cast?.lure).toBeUndefined();
  });

  it("keeps one baited float out through a miss and catches a later visitor", () => {
    const at = Date.UTC(2026, 11, 8, 3);
    const home = schoolNear("stream", { x: 51, z: 5 }, 4, at, localWater)[0];
    const pose = oceanShadowPose(home, at + 860, localWater, { x: 0, z: 0, facing: 0 });
    const target = { x: pose.x + .2 * Math.sin(pose.facing), z: pose.z + .2 * Math.cos(pose.facing) };
    const start = applyFishing({ ...emptyFishingLedger(), bait: 2 },
      { ...aimed, target, at: at - 2400, live: true, useBait: true }, () => { throw Error("premature roll"); }).ledger;
    const scan = { type: "search", site: "stream", id: aimed.id, at: at - 2400 + 860, habitat: "riffle", localWater } as const;
    const waiting = readFishingLedger(applyFishing(start, scan, () => .9999).ledger);
    expect(waiting.cast?.encounter?.outcome).toBe("searching");
    expect(applyFishing(waiting, scan).receipt?.type).toBe("stale");
    const reel = { type: "reel", site: "stream", id: aimed.id, at } as const;
    const pulled = applyFishing(waiting, reel);
    expect(pulled.receipt?.type).toBe("retracted");
    expect(applyFishing(pulled.ledger, { ...scan, at: at + 860 }).ledger.cast).toBeNull();
    const found = applyFishing(waiting, { ...scan, at: at + 860 }, () => .6).ledger;
    expect(found.bait).toBe(1);
    expect(found.cast?.shadow).toBe(home.key);
    expect(found.cast?.started).toBe(at - 2400);
    expect(found.cast?.encounter?.notice).toBeGreaterThan(3260);
    expect(applyFishing(found, { ...reel, at: found.cast!.bite }).receipt?.type).toBe("caught");
  });

  it("lands the shadow seen at detection and marks it shy after reeling", () => {
    const at = Date.UTC(2026, 11, 8, 3);
    const home = schoolNear("stream", { x: 51, z: 5 }, 4, at, localWater)[0];
    const pose = oceanShadowPose(home, at + 860, home.water, {x: 0, z: 0, facing: 0});
    const target = { x: pose.x + .2 * Math.sin(pose.facing), z: pose.z + .2 * Math.cos(pose.facing) };
    const action = { ...aimed, at, target };
    const base = applyFishing(emptyFishingLedger(), action, () => .6).ledger;
    const cast = base.cast!;
    expect(cast.shadow).toBe(home.key);
    expect(cast.fish).toBe(shadowSpecies("stream", shadowCell(cast.shadow!), at));
    const landed = applyFishing(readFishingLedger(base), { type: "reel", site: "stream", at: cast.bite, id: cast.id });
    expect(landed.receipt).toEqual({ type: "caught", fish: cast.fish });
    expect(landed.ledger.shy[home.key]).toBeGreaterThan(cast.bite);
    expect(applyFishing(landed.ledger, { ...action, at: cast.end + 1, id: "next" }).ledger.cast?.shadow).not.toBe(home.key);
  });

  it("keeps discovery history after selling, donating once and making a replica from three", () => {
    const saved = readFishingLedger({ ...emptyFishingLedger(), basket: { minnow: 5 } });
    const gift = applyFishing(saved, { type: "donateFish", item: "minnow" });
    expect(gift.ledger.donated).toEqual(["minnow"]);
    const replica = applyFishing(gift.ledger, { type: "makeFishModel", item: "minnow" });
    expect(replica.ledger.models).toEqual(["minnow"]);
    const sale = applyFishing(replica.ledger, { type: "sell" }).ledger;
    expect(sale.basket.minnow).toBe(0);
    expect(sale.discovered.minnow).toBe(5);
    expect(applyFishing(sale, { type: "makeFishModel", item: "minnow" }).ledger).toBe(sale);
  });

  it("scores a three-minute round once and only pays once per island day", () => {
    let ledger = applyFishing(emptyFishingLedger(), { type: "startTourney", site: "stream", at: 0 }).ledger;
    const creek = ({ x, z }: { x: number; z: number }) => x > 42 && x < 53 && Math.abs(z) > 2.15 && Math.abs(z) < 14;
    const targets = schoolNear("stream", { x: 49, z: 0 }, 12, 0, creek).slice(0, 3);
    for (const [i, home] of targets.entries()) {
      const id = String(i), at = i * 6000;
      const pose = oceanShadowPose(home, at + 860, home.water, {x: 0, z: 0, facing: 0});
      const target = { x: pose.x + .1 * Math.sin(pose.facing), z: pose.z + .1 * Math.cos(pose.facing) };
      const waiting = applyFishing(ledger, { ...aimed, id, at, target, localWater: creek }, () => .6).ledger;
      ledger = applyFishing(waiting, { type: "reel", site: "stream", id, at: waiting.cast!.bite }).ledger;
    }
    expect(ledger.tourney?.count).toBe(3);
    expect(applyFishing(ledger, { type: "claimTourney", at: 179999 }).receipt?.type).toBe("stale");
    ledger = applyFishing(ledger, { type: "claimTourney", at: 180000 }).ledger;
    expect(ledger.coins).toBe(6);
    const replay = { ...ledger, tourney: { count: 3, end: 360000, day: 0, site: "stream" as const } };
    expect(applyFishing(replay, { type: "claimTourney", at: 360000 }).ledger.coins).toBe(6);
  });
});

it("charges exactly one posted price for each bait pack", () => {
  const wallet = { ...emptyFishingLedger(), coins: 41 };
  const small = applyFishing(wallet, { type: "buyBait" });
  expect(small.ledger).toMatchObject({ coins: 32, bait: 3 });
  const large = applyFishing(small.ledger, { type: "buyBait", item: "bulk" });
  expect(large.ledger).toMatchObject({ coins: 0, bait: 15 });
  const short = { ...emptyFishingLedger(), coins: 31 };
  expect(applyFishing(short, { type: "buyBait", item: "bulk" }).ledger).toBe(short);
});
