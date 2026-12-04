export const FISH = {
  smelt: { price: 6, color: "#b0dce3" },
  wrasse: { price: 10, color: "#ec8b83" },
  amberjack: { price: 16, color: "#f6bf68" },
} as const;
export type Fish = keyof typeof FISH;
export const SPECIES = Object.keys(FISH) as Fish[];
export const REEL_PRICE = 18;
export const REEL_WINDOW = { standard: 1800, upgraded: 3200 };

export interface FishingCast {
  id: string;
  fish: Fish;
  bite: number;
  end: number;
}
export interface FishingLedger {
  coins: number;
  dispatchPaid?: boolean;
  basket: Record<Fish, number>;
  upgraded: boolean;
  cast: FishingCast | null;
}
export const emptyFishingLedger = (): FishingLedger => ({
  coins: 0,
  basket: { smelt: 0, wrasse: 0, amberjack: 0 },
  upgraded: false,
  cast: null,
});

export const basketValue = (ledger: FishingLedger) =>
  SPECIES.reduce((sum, fish) => sum + ledger.basket[fish] * FISH[fish].price, 0);

export type FishingAction =
  | { type: "cast"; at: number; id: string; waitRoll: number; fishRoll: number }
  | { type: "reel"; at: number; id: string }
  | { type: "sell" | "upgrade" | "dispatchBonus" };

export type FishingReceipt =
  | { type: "cast" | "early" | "late" | "empty" | "poor" | "owned" | "bought" | "stale" | "dispatchClaimed" }
  | { type: "caught"; fish: Fish }
  | { type: "sold" | "dispatchPaid"; coins: number };
export interface FishingChange {
  ledger: FishingLedger;
  receipt: FishingReceipt | null;
}

/** Apply one command to the most recently committed balance and active cast. */
export function applyFishing(ledger: FishingLedger, action: FishingAction): FishingChange {
  const result = (receipt: FishingReceipt, next = ledger): FishingChange => ({ ledger: next, receipt });
  switch (action.type) {
    case "cast": {
      if (ledger.cast && action.at <= ledger.cast.end) return result({ type: "stale" });
      const bite = action.at + 1700 + Math.round(action.waitRoll * 2000);
      const fish = action.fishRoll < 0.53 ? "smelt" : action.fishRoll < 0.86 ? "wrasse" : "amberjack";
      const end = bite + (ledger.upgraded ? REEL_WINDOW.upgraded : REEL_WINDOW.standard);
      return result({ type: "cast" }, { ...ledger, cast: { id: action.id, fish, bite, end } });
    }
    case "reel": {
      const cast = ledger.cast;
      if (!cast || cast.id !== action.id) return result({ type: "stale" });
      const next = { ...ledger, cast: null };
      if (action.at < cast.bite) return result({ type: "early" }, next);
      if (action.at > cast.end) return result({ type: "late" }, next);
      const fish = cast.fish;
      return result(
        { type: "caught", fish },
        { ...next, basket: { ...ledger.basket, [fish]: ledger.basket[fish] + 1 } },
      );
    }
    case "sell": {
      const coins = basketValue(ledger);
      if (!coins) return result({ type: "empty" });
      return result(
        { type: "sold", coins },
        { ...ledger, basket: emptyFishingLedger().basket, coins: ledger.coins + coins },
      );
    }
    case "dispatchBonus":
      if (ledger.dispatchPaid) return result({ type: "dispatchClaimed" });
      return result(
        { type: "dispatchPaid", coins: 6 },
        { ...ledger, coins: ledger.coins + 6, dispatchPaid: true },
      );
    case "upgrade":
      if (ledger.upgraded) return result({ type: "owned" });
      if (ledger.coins < REEL_PRICE) return result({ type: "poor" });
      return result({ type: "bought" }, { ...ledger, coins: ledger.coins - REEL_PRICE, upgraded: true });
  }
}
