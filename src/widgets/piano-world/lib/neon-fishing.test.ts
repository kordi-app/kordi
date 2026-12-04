import { describe, expect, it } from "vitest";
import { applyFishing, emptyFishingLedger, REEL_PRICE, REEL_WINDOW, type FishingLedger } from "./neon-fishing";

const cast = (ledger = emptyFishingLedger(), fishRoll = 0) =>
  applyFishing(ledger, { type: "cast", id: "cast-1", at: 10, waitRoll: 0, fishRoll }).ledger;
const reel = (ledger: FishingLedger, at: number, id = "cast-1") =>
  applyFishing(ledger, { type: "reel", at, id });

describe("neon fishing", () => {
  it.each([
    [0, "smelt"],
    [0.7, "wrasse"],
    [0.99, "amberjack"],
  ] as const)("roll %f can land %s once", (roll, fish) => {
    const waiting = cast(emptyFishingLedger(), roll);
    expect(reel(waiting, 1710, "old").ledger).toBe(waiting);
    const landed = reel(waiting, 1710);
    expect(landed.ledger.basket[fish]).toBe(1);
    expect(reel(landed.ledger, 1711).ledger).toBe(landed.ledger);
  });
  it("misses both early and late reels and rejects replacing a live cast", () => {
    const waiting = cast();
    expect(cast(waiting)).toBe(waiting);
    expect(reel(waiting, 1709).receipt).toEqual({ type: "early" });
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
    const ledger = { ...emptyFishingLedger(), basket: { smelt: 2, wrasse: 1, amberjack: 0 } };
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
