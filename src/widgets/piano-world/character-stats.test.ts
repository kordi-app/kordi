import { expect, it } from "vitest";
import { comboRange, cutPower, damageRange, initialGrowth, rollDamage } from "./character-stats";
import { applyFishing, emptyFishingLedger, levelPrice, levelTotal } from "./lib/neon-fishing";

it.each([[3, 2, 4], [10, 9, 11], [20, 18, 22], [36, 32, 40]])(
  "rolls the same inclusive range as the stat sheet for power %i", (power, min, max) => {
    expect(damageRange(power)).toEqual({ min, max });
    expect(rollDamage(power, 0, () => 0)).toBe(min);
    expect(rollDamage(power, 0, () => 0.5)).toBe(power);
    expect(rollDamage(power, 0, () => 0.999)).toBe(max);
    expect(rollDamage(power, 1, () => 0.5)).toBe(power - 1);
    expect(rollDamage(power, 100, () => 0)).toBe(1);
  },
);

it("shows the full combo range and preserves average attack power as strength increases", () => {
  expect(comboRange(10)).toEqual({ min: 8, max: 12 });
  for (const attack of [10, 11, 15, 25, 36]) {
    const cuts = [0, 1, 2].map(stage => cutPower(attack, stage));
    expect(cuts.reduce((sum, power) => sum + power, 0)).toBe(attack * 3);
    const ranges = cuts.map(damageRange);
    expect(comboRange(attack)).toEqual({ min: ranges[0].min, max: ranges[2].max });
  }
});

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
