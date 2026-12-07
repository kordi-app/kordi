import { describe, expect, it } from "vitest";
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
  readFishingLedger,
  type FishingLedger,
} from "./neon-fishing";

const cast = (ledger = emptyFishingLedger(), fishRoll = 0) =>
  applyFishing(ledger, { type: "cast", site: "north", id: "cast-1", at: 10, waitRoll: 0, fishRoll }).ledger;
const reel = (ledger: FishingLedger, at: number, id = "cast-1") =>
  applyFishing(ledger, { type: "reel", site: "north", at, id });

describe("neon fishing", () => {
  it.each([
    [0, "smelt"],
    [0.24, "wrasse"],
    [0.34, "amberjack"],
  ] as const)("roll %f can land %s once", (roll, fish) => {
    const waiting = cast(emptyFishingLedger(), roll);
    expect(reel(waiting, 3010, "old").ledger).toBe(waiting);
    const landed = reel(waiting, 3010);
    expect(landed.ledger.basket[fish]).toBe(1);
    expect(reel(landed.ledger, 3011).ledger).toBe(landed.ledger);
  });
  it("misses both early and late reels and rejects replacing a live cast", () => {
    const waiting = cast();
    expect(cast(waiting)).toBe(waiting);
    expect(reel(waiting, 3009).receipt).toEqual({ type: "early" });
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
    const ledger = readFishingLedger({ ...emptyFishingLedger(), basket: { smelt: 2, wrasse: 1, amberjack: 0 } });
    expect(applyFishing(ledger, { type: "upgrade" }).ledger).toBe(ledger);
    const sold = applyFishing(ledger, { type: "sell" }).ledger;
    expect(sold.coins).toBe(22);
    expect(applyFishing(sold, { type: "sell" }).ledger).toBe(sold);
    const upgraded = applyFishing(sold, { type: "upgrade" }).ledger;
    expect(upgraded.coins).toBe(22 - REEL_PRICE);
    expect(applyFishing(upgraded, { type: "upgrade" }).ledger).toBe(upgraded);
    const next = cast(upgraded).cast!;
    expect(next.end - next.bite).toBe(REEL_WINDOW.upgraded);
    expect(next.end - next.bite).toBeGreaterThan(REEL_WINDOW.standard);
  });
});

describe("the two Grand Hall fishing grounds", () => {
  it("offers disjoint and reachable catches at each fishing spot", () => {
    expect(new Set(SPECIES).size).toBe(23);
    for (const site of ["front", "north", "stream"] as const) {
      const rolled = Array.from({ length: 100 }, (_, i) => fishAt(site, (i + 0.5) / 100));
      expect(new Set(rolled)).toEqual(new Set(FISH_BY_SITE[site]));
      expect(new Set(rolled).size).toBe(site === "stream" ? 3 : 10);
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
    expect(applyFishing(north, { type: "reel", site: "front", at: 3010, id: "cast-1" }).ledger).toBe(north);
    const landed = reel(north, 3010);
    const front = applyFishing(landed.ledger, {
      type: "cast", site: "front", at: 3020, id: "cast-2", waitRoll: 0, fishRoll: 0,
    }).ledger;
    expect(front.cast?.fish).toBe("clownfish");
    const action = { type: "reel", site: "front", id: "cast-2", at: 6020 } as const;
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

describe("harbor wardrobe", () => {
  it("spends the fish seller’s proceeds once and retains outfits across reads", () => {
    const original = readFishingLedger({ coins: 0, basket: { smelt: 2 }, cast: null, upgraded: true });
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
