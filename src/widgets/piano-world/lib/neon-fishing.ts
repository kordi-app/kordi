import type { CastTarget } from "../fishing-target";
import { EMPTY_TAILOR_LOOK, TAILOR_PRICES, tailorSlot, tryTailorItem, type TailorItemId, type TailorLook, type TailorSlot } from "@/entities/character/catalog";

import { FISH, SPECIES, fishingDay, fishAt, seasonalFishAt, type Fish, type FishingSite } from "./fishing-catalog";
import { baitSpecies, shadowForCast, shadowSpecies, schoolTime, SHADOW_COOLDOWN_MS } from "../fishing-water";

export * from "./fishing-catalog";
export const REEL_PRICE = 18;
export const BAIT_PRICE = 3;
export const BAIT_PACK = 3;
export const TOURNEY_LENGTH = 180_000;

export type CatchRound = { end: number; site: FishingSite; count: number; day: number };

export const REEL_WINDOW = { standard: 1100, upgraded: 1900 };

export interface FishingCast {
  site: FishingSite;
  dry?: boolean;
  lure?: CastTarget | null;
  /** Stable school and shadow, chosen when the line lands. */
  shadow?: string | null;
  school?: number | null;
  target?: CastTarget | null;
  id: string;
  /** Guest draw. Account casts derive their result from the confirmed shadow on reel. */
  fish?: Fish;
  started?: number;
  bite: number;
  end: number;
  /** Client-view time when replacement is safe even on a faster next request. */
  recastAfter?: number;
}

export const castBlocksNewLine = (cast: FishingCast | null | undefined, now: number) =>
  Boolean(cast && now <= (cast.recastAfter ?? cast.end));
export interface FishingLedger {
  deviceOnly?: boolean;
  bait: number;
  discovered: Partial<Record<Fish, number>>;
  donated: Fish[];
  models: Fish[];
  shy: Record<string, number>;
  /** Account-clock correction for the rendered school, never used to award a catch. */
  clockOffset?: number;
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
  shy: {},
  tourney: null,
  wardrobe: { owned: [], look: { ...EMPTY_TAILOR_LOOK } },
  basket: Object.fromEntries(SPECIES.map((fish) => [fish, 0])) as Record<Fish, number>,
  upgraded: false,
  cast: null,
});

/** The first release stored only three basket keys and its casts all came from the northern pier. */
type NewFields = "bait" | "discovered" | "donated" | "models" | "tourney" | "shy";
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
    donated: (stored.donated ?? []).filter((fish) => SPECIES.includes(fish)),
    models: (stored.models ?? []).filter((fish) => SPECIES.includes(fish)),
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
  | { type: "cast"; site: FishingSite; at: number; id: string; waitRoll: number; fishRoll: number; target?: CastTarget;
      hunt?: boolean; useBait?: boolean; localWater?: (point: CastTarget) => boolean }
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

function quietWater(shy: FishingLedger["shy"], at: number, shadow?: string | null) {
  const active = Object.fromEntries(Object.entries(shy).filter(([, until]) => until > at));
  if (shadow) active[shadow] = at + SHADOW_COOLDOWN_MS;
  return active;
}

/** Apply one command to the most recently committed balance and active cast. */
export function applyFishing(ledger: FishingLedger, action: FishingAction): FishingChange {
  const result = (receipt: FishingReceipt, next = ledger): FishingChange => ({ ledger: next, receipt });
  switch (action.type) {
    case "cast": {
      if (ledger.cast && action.at <= ledger.cast.end) return result({ type: "stale" });
      const baited = Boolean(action.hunt && action.useBait && ledger.bait);
      const shy = quietWater(ledger.shy, action.at, ledger.cast?.shadow);
      const shadow = action.hunt && action.target && action.localWater && shadowForCast(action.target, action.localWater,
        { bait: baited, shy, now: action.at, ocean: action.site !== "stream" });
      const lure = shadow ? { x: shadow.x, z: shadow.z } : baited ? action.target : undefined;
      const dry = Boolean(action.hunt && !lure);
      const bite = action.at + (action.hunt ? dry ? 6500 : 3200 + Math.round(action.waitRoll * 2200)
        : 5000 + Math.round(action.waitRoll * 4500));
      const school = schoolTime(action.at);
      const fish = shadow ? shadowSpecies(action.site, shadow, school) : dry ? undefined
        : baited && action.target ? baitSpecies(action.site, action.target, school)
        : action.hunt ? seasonalFishAt(action.site, action.fishRoll, action.at) : fishAt(action.site, action.fishRoll);
      const end = bite + (ledger.upgraded ? REEL_WINDOW.upgraded : REEL_WINDOW.standard);
      return result({ type: dry ? "dry" : "cast" }, {
        ...ledger, shy, bait: ledger.bait - Number(baited),
        cast: { id: action.id, site: action.site, fish, bite, end, started: action.at, target: action.target, dry, lure,
          shadow: shadow ? shadow.key : undefined, school },
      });
    }
    case "reel": {
      const cast = ledger.cast;
      if (!cast || cast.id !== action.id || cast.site !== action.site) return result({ type: "stale" });
      const next = { ...ledger, cast: null, shy: quietWater(ledger.shy, action.at, cast.shadow) };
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
