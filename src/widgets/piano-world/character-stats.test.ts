import { expect, it } from "vitest";
import { initialGrowth } from "./character-stats";
import { applyFishing, emptyFishingLedger, levelPrice, levelTotal } from "./lib/neon-fishing";

it("only quotes a positive increasing, configured level price", () => {
  expect(levelPrice(1, null)).toBeNull();
  expect(levelPrice(3, { first: 23, increase: 7 })).toBe(37);
  expect(levelPrice(1, { first: 23, increase: 0 })).toBeNull();
  expect(levelPrice(100_000, { first: 1, increase: 100_000 })).toBeNull();
});

it("never grants a level or points through the offline ledger", () => {
  const guest = { ...emptyFishingLedger(), coins: 100, growth: initialGrowth };
  expect(applyFishing(guest, { type: "levelUp", quantity: 1, quotedPrice: 23 }).receipt?.type).toBe("stale");
  const attributes = { ...initialGrowth.attributes, vigor: 1 };
  expect(applyFishing(guest, { type: "allocateStats", attributes }).receipt?.type).toBe("stale");
  expect(guest.coins).toBe(100);
  expect(guest.growth.level).toBe(1);
  expect(guest.growth.attributes.vigor).toBe(0);
});

it("quotes all intervening levels and never submits a partial purchase", () => {
  expect(levelTotal(1, 1)).toBe(100);
  expect(levelTotal(1, 3)).toBe(450);
  expect(levelTotal(4, 2)).toBe(550);
  for (const count of [-1, 0, 1.5, 100]) expect(levelTotal(1, count)).toBeNull();
});
