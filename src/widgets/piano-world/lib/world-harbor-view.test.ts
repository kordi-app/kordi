import { expect, it } from "vitest";
import { emptyFishingLedger } from "./neon-fishing";
import { selectWorldHarbor } from "./world-harbor-view";

it("keeps the same render snapshot for wallet, basket, and time-estimate noise", () => {
  const ledger = { ...emptyFishingLedger(), clockOffset: 22, shy: { "12:1": 2000 } };
  const current = selectWorldHarbor(ledger);
  expect(selectWorldHarbor({
    ...ledger, clockOffset: 81, shy: { "12:1": 2059 }, donated: [], models: [],
    coins: 30, basket: { ...ledger.basket, minnow: 1 },
  }, current)).toBe(current);
});

it("updates the costume or the collection independently", () => {
  const ledger = emptyFishingLedger();
  const current = selectWorldHarbor(ledger)!;
  const donation = selectWorldHarbor({ ...ledger, donated: ["minnow"] }, current)!;
  expect(donation.collection.donated).toEqual(["minnow"]);
  expect(donation.look).toBe(current.look);
  const newHat = selectWorldHarbor({ ...ledger, wardrobe: {
    ...ledger.wardrobe, look: { ...ledger.wardrobe.look, garment: "tide-sailor" },
  } }, current)!;
  expect(newHat.look.garment).toBe("tide-sailor");
  expect(newHat.collection).toBe(current.collection);
  expect(selectWorldHarbor(null, current)).toBeNull();
});
