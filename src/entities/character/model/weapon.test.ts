import { expect, it } from "vitest";
import { equippedWeapon, starterSword } from "./weapon";

it("does not infer a member's equipment from guest defaults or mere ownership", () => {
  expect(equippedWeapon()).toBeUndefined();
  expect(equippedWeapon([])).toBeUndefined();
  expect(equippedWeapon([{ ...starterSword, equipped: false }])).toBeUndefined();
  const selected = { ...starterSword, speed: "fast", lightFp: 2, heavyFp: 9 };
  expect(equippedWeapon([{ ...starterSword, id: "other", equipped: false }, selected])).toBe(selected);
});

it("does not substitute Cadence when an older client cannot play the equipped attack", () => {
  for (const invalid of [
    { id: "future" }, { lightAction: "future" }, { heavyAction: "future" },
    { speed: "unknown" }, { heavyFp: -1 }, { lightFp: 1.5 },
  ]) {
    expect(equippedWeapon([{ ...starterSword, ...invalid }])).toBeUndefined();
  }
});
