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
export const BAIT_PRICE = 3;
export const BAIT_PACK = 3;
export const TOURNEY_LENGTH = 180_000;
const KST_OFFSET = 9 * 3_600_000;
export const fishingDay = (now: number) => Math.floor((now + KST_OFFSET) / 86_400_000);
export const fishingHour = (now: number) => new Date(now + KST_OFFSET).getUTCHours();
const dayFish = new Set<Fish>(["wrasse", "amberjack", "clownfish", "butterflyfish", "flyingfish", "blueTang"]);
const nightFish = new Set<Fish>(["wolffish", "dogfish", "monkfish", "lionfish", "needlefish", "crayfish"]);
const coolSeason = new Set<Fish>(["smelt", "cod", "halibut", "herring", "trout"]);

export function fishPeriod(fish: Fish) {
  return dayFish.has(fish) ? "day" : nightFish.has(fish) ? "night" : "any";
}

export function daytimeFishing(now: number) {
  const hour = fishingHour(now);
  return hour >= 6 && hour < 19;
}

export function catchWeight(fish: Fish, now: number) {
  const period = fishPeriod(fish);
  if (period !== "any" && (period === "day") !== daytimeFishing(now)) return 0;
  const month = new Date(now + KST_OFFSET).getUTCMonth() + 1;
  const cool = month >= 10 || month <= 3;
  return .9 ** FISH[fish].price * (cool === coolSeason.has(fish) ? 1.2 : 1);
}

export function seasonalFishAt(site: FishingSite, roll: number, now: number): Fish {
  const fish = FISH_BY_SITE[site].filter(id => catchWeight(id, now) > 0);
  let ticket = roll * fish.reduce((sum, id) => sum + catchWeight(id, now), 0);
  for (const id of fish) {
    ticket -= catchWeight(id, now);
    if (ticket < 0) return id;
  }
  return fish[fish.length - 1];
}

export type CatchRound = { end: number; site: FishingSite; count: number; day: number };

export const REEL_WINDOW = { standard: 1100, upgraded: 1900 };

export interface FishingCast {
  site: FishingSite;
  dry?: boolean;
  lure?: CastTarget | null;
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
  bait: number;
  discovered: Partial<Record<Fish, number>>;
  donated: Fish[];
  models: Fish[];
  tourney: CatchRound | null;
  tourneyRewardDay?: number;
  wardrobe: { owned: TailorItemId[]; look: TailorLook };
  coins: number;
  dispatchPaid?: boolean;
  basket: Record<Fish, number>;
  upgraded: boolean;
  cast: FishingCast | null;
}
export const emptyFishingLedger = (): FishingLedger => ({
  coins: 0,
  bait: 0,
  discovered: {},
  donated: [],
  models: [],
  tourney: null,
  wardrobe: { owned: [], look: { ...EMPTY_TAILOR_LOOK } },
  basket: Object.fromEntries(SPECIES.map((fish) => [fish, 0])) as Record<Fish, number>,
  upgraded: false,
  cast: null,
});

/** The first release stored only three basket keys and its casts all came from the northern pier. */
type NewFields = "bait" | "discovered" | "donated" | "models" | "tourney";
type StoredLedger = Omit<FishingLedger, "basket" | "cast" | "wardrobe" | NewFields> & Partial<Pick<FishingLedger, NewFields>> & {
  wardrobe?: FishingLedger["wardrobe"];
  basket: Partial<Record<Fish, number>>;
  cast: (Omit<FishingCast, "site"> & { site?: FishingSite }) | null;
};
export function readFishingLedger(stored?: StoredLedger): FishingLedger {
  const initial = emptyFishingLedger();
  if (!stored) return initial;
  const discovered = { ...stored.discovered };
  for (const fish of SPECIES) {
    if ((stored.basket[fish] ?? 0) > (discovered[fish] ?? 0)) discovered[fish] = stored.basket[fish];
  }
  return {
    ...initial,
    ...stored,
    discovered,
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
  | { type: "cast"; site: FishingSite; at: number; id: string; waitRoll: number; fishRoll: number; target?: CastTarget; arcHeight?: number; hunt?: boolean; useBait?: boolean; lure?: CastTarget }
  | { type: "reel"; site: FishingSite; at: number; id: string }
  | { type: "startTourney"; at: number; site: FishingSite }
  | { type: "claimTourney"; at: number }
  | { type: "donateFish" | "makeFishModel"; item: Fish }
  | { type: "buyBait" | "sell" | "upgrade" | "dispatchBonus" };

export type FishingReceipt =
  | { type: "dry" | "retracted" | "baitBought" | "donatedFish" | "modeledFish" | "tourneyStarted" | "tourneyFinished" | "cast" | "early" | "late" | "empty" | "poor" | "owned" | "bought" | "stale" | "dispatchClaimed" }
  | { type: "caught"; fish: Fish }
  | { type: "sold" | "dispatchPaid" | "tourneyReward"; coins: number };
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
      const baited = Boolean(action.hunt && action.useBait && ledger.bait);
      const lure = baited ? action.target : action.lure;
      const dry = Boolean(action.hunt && !lure);
      const bite = action.at + (dry ? 11000 : 5000 + Math.round(action.waitRoll * 4500));
      const fish = dry ? undefined : action.hunt ? seasonalFishAt(action.site, action.fishRoll, action.at) : fishAt(action.site, action.fishRoll);
      const end = bite + (ledger.upgraded ? REEL_WINDOW.upgraded : REEL_WINDOW.standard);
      return result({ type: dry ? "dry" : "cast" }, {
        ...ledger, bait: ledger.bait - Number(baited),
        cast: { id: action.id, site: action.site, fish, bite, end, started: action.at, target: action.target, dry, lure },
      });
    }
    case "reel": {
      const cast = ledger.cast;
      if (!cast || cast.id !== action.id || cast.site !== action.site) return result({ type: "stale" });
      const next = { ...ledger, cast: null };
      if (cast.dry) return result({ type: "retracted" }, next);
      if (action.at < cast.bite) return result({ type: "early" }, next);
      if (action.at > cast.end) return result({ type: "late" }, next);
      const fish = cast.fish;
      if (!fish) return result({ type: "stale" }, next);
      const round = ledger.tourney;
      const eligible = Boolean(cast.lure) && round && round.site === cast.site && action.at <= round.end
        && (cast.started ?? 0) >= round.end - TOURNEY_LENGTH;
      return result({ type: "caught", fish }, {
        ...next, basket: { ...ledger.basket, [fish]: ledger.basket[fish] + 1 },
        discovered: { ...ledger.discovered, [fish]: (ledger.discovered[fish] ?? 0) + 1 },
        tourney: eligible ? { ...round, count: round.count + 1 } : round,
      });
    }
    case "buyBait": {
      if (ledger.coins < BAIT_PRICE) return result({ type: "poor" });
      return result({ type: "baitBought" }, { ...ledger, coins: ledger.coins - BAIT_PRICE, bait: ledger.bait + BAIT_PACK });
    }
    case "donateFish":
    case "makeFishModel": {
      const model = action.type === "makeFishModel";
      const field = model ? "models" : "donated";
      const cost = model ? 3 : 1;
      if (ledger[field].includes(action.item)) return result({ type: "owned" });
      if ((ledger.basket[action.item] ?? 0) < cost) return result({ type: "empty" });
      return result({ type: model ? "modeledFish" : "donatedFish" }, {
        ...ledger, [field]: [...ledger[field], action.item],
        basket: { ...ledger.basket, [action.item]: ledger.basket[action.item] - cost },
      });
    }
    case "startTourney": {
      if (ledger.tourney || (ledger.cast && action.at <= ledger.cast.end)) return result({ type: "stale" });
      return result({ type: "tourneyStarted" }, {
        ...ledger, tourney: { site: action.site, end: action.at + TOURNEY_LENGTH, count: 0, day: fishingDay(action.at) },
      });
    }
    case "claimTourney": {
      const round = ledger.tourney;
      if (!round || action.at < round.end) return result({ type: "stale" });
      const next = { ...ledger, tourney: null };
      if (round.count < 3 || round.day === ledger.tourneyRewardDay) return result({ type: "tourneyFinished" }, next);
      const coins = Math.min(18, round.count * 2);
      return result({ type: "tourneyReward", coins }, { ...next, coins: ledger.coins + coins, tourneyRewardDay: round.day });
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
