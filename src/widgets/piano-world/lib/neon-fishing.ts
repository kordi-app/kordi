import type { CastTarget } from "../fishing-target";
import { EMPTY_TAILOR_LOOK, TAILOR_PRICES, tailorSlot, tryTailorItem, type TailorItemId, type TailorLook, type TailorSlot } from "@/entities/character/catalog";

/** Each shore has its own catch table. Weights apply within that shore only. */
const northFish = {
  smelt: { price: 6 },
  wrasse: { price: 10 },
  amberjack: { price: 16 },
  cod: { price: 9 },
  halibut: { price: 17 },
  wolffish: { price: 22 },
  herring: { price: 5 },
  rockfish: { price: 12 },
  dogfish: { price: 23 },
  monkfish: { price: 28 },
} as const;
const southFish = {
  clownfish: { price: 7 },
  butterflyfish: { price: 10 },
  seahorse: { price: 17 },
  lionfish: { price: 21 },
  stingray: { price: 25 },
  pufferfish: { price: 11 },
  flyingfish: { price: 13 },
  needlefish: { price: 8 },
  parrotfish: { price: 16 },
  blueTang: { price: 18 },
} as const;

const streamFish = { minnow: { price: 5 }, trout: { price: 14 }, crayfish: { price: 19 } } as const;

export type StreamFish = keyof typeof streamFish;
export type NorthFish = keyof typeof northFish;
export type SouthFish = keyof typeof southFish;
export type Fish = NorthFish | SouthFish | StreamFish;
export type FishingSite = "north" | "front" | "stream";
export const FISH = { ...northFish, ...southFish, ...streamFish };
export const FISH_BY_SITE = {
  north: Object.keys(northFish) as NorthFish[],
  front: Object.keys(southFish) as SouthFish[],
  stream: Object.keys(streamFish) as StreamFish[],
};
export const SPECIES: readonly Fish[] = [...FISH_BY_SITE.north, ...FISH_BY_SITE.front, ...FISH_BY_SITE.stream];

/** Each additional credit of sale value reduces a species' relative chance by 10%.
 * Normalize at each pier, since only its local species can take the bait. */
function localChances(ids: readonly Fish[]) {
  const weights = ids.map((id) => 0.9 ** FISH[id].price);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return ids.map((id, i) => [id, weights[i] / total] as const);
}

export const CATCH_CHANCE = Object.fromEntries([
  ...localChances(FISH_BY_SITE.north),
  ...localChances(FISH_BY_SITE.front),
  ...localChances(FISH_BY_SITE.stream),
]) as Readonly<Record<Fish, number>>;

export function fishAt(site: FishingSite, roll: number): Fish {
  const choices = FISH_BY_SITE[site];
  let ticket = roll;
  for (const fish of choices) {
    ticket -= CATCH_CHANCE[fish];
    if (ticket < 0) return fish;
  }
  return choices[choices.length - 1];
}

export const REEL_PRICE = 18;
export const REEL_WINDOW = { standard: 1100, upgraded: 1900 };

export interface FishingCast {
  site: FishingSite;
  target?: CastTarget | null;
  id: string;
  /** Guests persist their draw here. The account API draws only after a successful reel. */
  fish?: Fish;
  started?: number;
  bite: number;
  end: number;
}
export interface FishingLedger {
  deviceOnly?: boolean;
  wardrobe: { owned: TailorItemId[]; look: TailorLook };
  coins: number;
  dispatchPaid?: boolean;
  basket: Record<Fish, number>;
  upgraded: boolean;
  cast: FishingCast | null;
}
export const emptyFishingLedger = (): FishingLedger => ({
  coins: 0,
  wardrobe: { owned: [], look: { ...EMPTY_TAILOR_LOOK } },
  basket: Object.fromEntries(SPECIES.map((fish) => [fish, 0])) as Record<Fish, number>,
  upgraded: false,
  cast: null,
});

/** The first release stored only three basket keys and its casts all came from the northern pier. */
type StoredLedger = Omit<FishingLedger, "basket" | "cast" | "wardrobe"> & {
  wardrobe?: FishingLedger["wardrobe"];
  basket: Partial<Record<Fish, number>>;
  cast: (Omit<FishingCast, "site"> & { site?: FishingSite }) | null;
};
export function readFishingLedger(stored?: StoredLedger): FishingLedger {
  const initial = emptyFishingLedger();
  if (!stored) return initial;
  return {
    ...stored,
    wardrobe: stored.wardrobe ?? initial.wardrobe,
    basket: { ...initial.basket, ...stored.basket },
    cast: stored.cast ? { ...stored.cast, site: stored.cast.site ?? "north" } : null,
  };
}

export const basketValue = (ledger: FishingLedger) =>
  SPECIES.reduce((sum, fish) => sum + ledger.basket[fish] * FISH[fish].price, 0);

export type FishingAction =
  | { type: "buyFashion" | "wearFashion"; item: TailorItemId }
  | { type: "removeFashion"; slot: TailorSlot }
  | { type: "cast"; site: FishingSite; at: number; id: string; waitRoll: number; fishRoll: number; target?: CastTarget }
  | { type: "reel"; site: FishingSite; at: number; id: string }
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
      const bite = action.at + 3000 + Math.round(action.waitRoll * 3200);
      const fish = fishAt(action.site, action.fishRoll);
      const end = bite + (ledger.upgraded ? REEL_WINDOW.upgraded : REEL_WINDOW.standard);
      return result({ type: "cast" }, { ...ledger, cast: { id: action.id, site: action.site, fish, bite, end, started: action.at, target: action.target } });
    }
    case "reel": {
      const cast = ledger.cast;
      if (!cast || cast.id !== action.id || cast.site !== action.site) return result({ type: "stale" });
      const next = { ...ledger, cast: null };
      if (action.at < cast.bite) return result({ type: "early" }, next);
      if (action.at > cast.end) return result({ type: "late" }, next);
      const fish = cast.fish;
      if (!fish) return result({ type: "stale" }, next);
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
    case "buyFashion": {
      const { item } = action;
      const price = TAILOR_PRICES[item];
      if (ledger.wardrobe.owned.includes(item)) return result({ type: "owned" });
      if (ledger.coins < price) return result({ type: "poor" });
      return result({ type: "bought" }, {
        ...ledger, coins: ledger.coins - price,
        wardrobe: { owned: [...ledger.wardrobe.owned, item], look: tryTailorItem(ledger.wardrobe.look, item) },
      });
    }
    case "wearFashion": {
      const { item } = action;
      const { owned, look } = ledger.wardrobe;
      if (!owned.includes(item) || look[tailorSlot(item)] === item) return result({ type: "stale" });
      return result({ type: "owned" }, { ...ledger, wardrobe: { owned, look: tryTailorItem(look, item) } });
    }
    case "removeFashion": {
      const { owned, look } = ledger.wardrobe;
      if (!look[action.slot]) return result({ type: "stale" });
      return result({ type: "owned" }, { ...ledger, wardrobe: { owned, look: { ...look, [action.slot]: null } } });
    }
    case "dispatchBonus":
      if (ledger.dispatchPaid) return result({ type: "dispatchClaimed" });
      return result({ type: "dispatchPaid", coins: 6 }, { ...ledger, coins: ledger.coins + 6, dispatchPaid: true });
    case "upgrade":
      if (ledger.upgraded) return result({ type: "owned" });
      if (ledger.coins < REEL_PRICE) return result({ type: "poor" });
      return result({ type: "bought" }, { ...ledger, coins: ledger.coins - REEL_PRICE, upgraded: true });
  }
}
