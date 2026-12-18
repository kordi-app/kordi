import type { Allocation, CharacterGrowth } from "../character-stats";
import { specimen, updateRecord, type FishRecord } from "./fish-record";
import { worldNow } from "../world-clock";
import economy from "@/shared/config/world-economy.json";
import { ENCOUNTER_VERSION, SPLASH_MS, SEARCH_MS, planEncounter, isFishingFood, type Encounter, type FishingFood, type FishingHabitat } from "./fishing-encounter";
import type { CastTarget } from "../fishing-target";
import { EMPTY_TAILOR_LOOK, TAILOR_PRICES, tailorSlot, tryTailorItem, type TailorItemId, type TailorLook, type TailorSlot } from "@/entities/character/catalog";

import { FISH, SPECIES, fishReelWindow, fishingDay, fishAt, type Fish, type FishingSite } from "./fishing-catalog";
import { shadowCooldownMs, schoolHour, shadowCell, type Replacements } from "../fishing-water";

export * from "./fishing-catalog";
export const hasNoteWallet = (owner: string) => owner.startsWith("member:");

export function levelPrice(level: number, rule: { first: number; increase: number } | null = economy.levelUp) {
  if (!rule || rule.first <= 0 || rule.increase <= 0) return null;
  const price = rule.first + (level - 1) * rule.increase;
  return Number.isSafeInteger(price) && price <= 1_000_000_000 ? price : null;
}

export function levelTotal(level: number, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
  const first = levelPrice(level);
  const last = levelPrice(level + quantity - 1);
  if (first === null || last === null) return null;
  const total = ((first + last) * quantity) / 2;
  return total <= 1_000_000_000 ? total : null;
}

export const POTIONS = economy.potions;
export type Potion = keyof typeof POTIONS;
export interface PotionStock { health: number; focus: number; revival?: number; version: number }

export const REEL_PRICE = economy.reelPrice;
export const BAIT_OFFERS = { pack: economy.bait, bulk: economy.bulkBait };
export const TOURNEY_LENGTH = 180_000;

export type CatchRound = { end: number; site: FishingSite; count: number; day: number };

export interface FishingCast {
  site: FishingSite;
  encounter?: Encounter | null;
  dry?: boolean;
  lure?: CastTarget | null;
  /** Stable school and shadow once a fish notices the float. */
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
  growth?: CharacterGrowth;
  potions?: PotionStock;
  bait: number;
  recentCasts?: string[];
  food?: FishingFood;
  baitLosses?: Partial<Record<FishingSite, number>>;
  records?: Partial<Record<Fish, FishRecord>>;
  discovered: Partial<Record<Fish, number>>;
  donated: Fish[];
  models: Fish[];
  shy: Record<string, number>;
  replacements: Replacements;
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
  food: "basic",
  baitLosses: {},
  discovered: {},
  donated: [],
  models: [],
  shy: {},
  replacements: {},
  tourney: null,
  wardrobe: { owned: [], look: { ...EMPTY_TAILOR_LOOK } },
  basket: Object.fromEntries(SPECIES.map((fish) => [fish, 0])) as Record<Fish, number>,
  upgraded: false,
  cast: null,
});

/** The first release stored only three basket keys and its casts all came from the northern pier. */
type NewFields = "bait" | "discovered" | "donated" | "models" | "tourney" | "shy" | "replacements";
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
    food: isFishingFood(stored.food) ? stored.food : "basic",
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
  | { type: "levelUp"; quotedPrice: number; quantity: number }
  | { type: "buyPotion"; item: Potion; quantity: number; quotedPrice: number; potionVersion: number }
  | { type: "usePotion"; item: Potion; potionVersion: number; id?: string }
  | { type: "allocateStats"; attributes: Allocation }
  | { type: "equipFood"; item: FishingFood }
  | { type: "buyFashion" | "wearFashion"; item: TailorItemId }
  | { type: "removeFashion"; slot: TailorSlot }
  | { type: "cast"; site: FishingSite; at: number; id: string; waitRoll: number; fishRoll: number; target?: CastTarget;
      live?: boolean; hunt?: boolean; useBait?: boolean; habitat?: FishingHabitat; localWater?: (point: CastTarget) => boolean }
  | { type: "search"; site: FishingSite; id: string; at: number; habitat: FishingHabitat; localWater: (point: CastTarget) => boolean }
  | { type: "reel" | "retract"; site: FishingSite; at: number; id: string }
  | { type: "startTourney"; at: number; site: FishingSite }
  | { type: "claimTourney"; at: number }
  | { type: "donateFish" | "makeFishModel"; item: Fish }
  | { type: "buyBait"; item?: keyof typeof BAIT_OFFERS }
  | { type: "sell" | "upgrade" | "dispatchBonus" };

export type FishingReceipt =
  | { type: "leveled" | "allocated" | "potionBought" | "potionUsed" }
  | { type: "foodEquipped" | "stolen" | "dry" | "retracted" | "baitBought" | "donatedFish" | "modeledFish" | "tourneyStarted" | "tourneyFinished" | "cast" | "early" | "late" | "empty" | "poor" | "owned" | "bought" | "stale" | "dispatchClaimed" | "walletFull" }
  | { type: "caught"; fish: Fish }
  | { type: "sold" | "dispatchPaid" | "tourneyReward"; coins: number };
export interface FishingChange {
  ledger: FishingLedger;
  receipt: FishingReceipt | null;
}

/** Resolve the resident once, independently of the reward. A late recast still
 * retires the fish, even when its cooldown has already elapsed. */
export function finishShadow(ledger: FishingLedger, at: number) {
  const { cast } = ledger;
  const shy = Object.fromEntries(Object.entries(ledger.shy).filter(([, until]) => until > at));
  if (!cast?.shadow) return { shy, replacements: ledger.replacements };
  const synced = worldNow(at);
  const key = cast.shadow;
  const cooldown = shadowCooldownMs(cast.site, cast.target);
  if (at < cast.end + cooldown) shy[key] = at + cooldown;
  const replacements = Object.fromEntries(Object.entries(ledger.replacements).filter(([id, entry]) => {
    const { cellX, cellZ } = shadowCell(id);
    return entry.hour === schoolHour(cellX, cellZ, synced);
  }));
  const { cellX, cellZ } = shadowCell(key);
  const hour = schoolHour(cellX, cellZ, cast.school ?? synced);
  if (hour === schoolHour(cellX, cellZ, synced)) {
    replacements[key] = { hour, generation: (cast.encounter?.generation ?? 0) + 1 };
  }
  return { shy, replacements };
}

function settleBaitLoss(ledger: FishingLedger, at: number) {
  const losses = ledger.baitLosses ?? {};
  const cast = ledger.cast;
  if (!cast?.encounter || cast.dry || at < cast.bite) return losses;
  return { ...losses, [cast.site]: cast.encounter.outcome === "stolen" ? Math.min(2, (losses[cast.site] ?? 0) + 1) : 0 };
}

// While searching, bite is the earliest allowed scan and end releases abandoned lines.
function waitingLine(id: string, site: FishingSite, target: CastTarget, started: number, food: FishingFood,
  baited: boolean, next: number, frightened: string[] = []): FishingCast {
  const delay = next - started;
  return { id, site, target, started, bite: next, end: next + 12000, dry: true,
    encounter: { version: ENCOUNTER_VERSION, food, baited, frightened, outcome: "searching", notice: delay, arrival: delay, taps: [] } };
}

/** Apply one command to the most recently committed balance and active cast. */
export function applyFishing(ledger: FishingLedger, action: FishingAction, random: () => number = Math.random): FishingChange {
  const result = (receipt: FishingReceipt, next = ledger): FishingChange => ({ ledger: next, receipt });
  switch (action.type) {
    case "buyPotion":
    case "usePotion":
    case "levelUp":
    case "allocateStats": return result({ type: "stale" }); // Account only.
    case "equipFood": return result({ type: "foodEquipped" }, { ...ledger, food: action.item });
    case "cast": {
      if (ledger.recentCasts?.includes(action.id) || (ledger.cast && (ledger.cast.id === action.id || action.at <= ledger.cast.end))) return result({ type: "stale" });
      const baited = Boolean(action.hunt && action.useBait && ledger.bait);
      const { shy, replacements } = finishShadow(ledger, action.at);
      const baitLosses = settleBaitLoss(ledger, action.at);
      const { id, site, at: started, target } = action;
      let cast: FishingCast;
      if (action.live && action.hunt && target) {
        cast = waitingLine(id, site, target, started, ledger.food ?? "basic", baited, started + SPLASH_MS);
      } else if (action.hunt && target && action.localWater) {
        const synced = worldNow(started);
        const plan = planEncounter(site, target, synced, ledger.food ?? "basic", baited, Object.fromEntries(Object.entries(shy).map(([key, until]) => [key, until + synced - started])), baitLosses[site] ?? 0,
          ledger.upgraded, action.localWater, random, action.habitat, false, replacements);
        cast = { id, site, started, target, ...plan, bite: plan.bite + (started - synced), end: plan.end + (started - synced) };
      } else {
        const fish = fishAt(site, action.fishRoll);
        const bite = started + 5000 + Math.round(action.waitRoll * 4500);
        cast = { id, site, started, target, fish, bite, end: bite + fishReelWindow(fish, ledger.upgraded) };
      }
      return result({ type: cast.dry && !action.live ? "dry" : "cast" }, {
        ...ledger, cast, shy, replacements, baitLosses, recentCasts: [...(ledger.recentCasts ?? []).slice(-63), id], bait: ledger.bait - Number(baited),
      });
    }
    case "search": {
      const line = ledger.cast;
      const { at, site, id } = action;
      if (!line?.target || line.started == null || line.site !== site || line.id !== id ||
          line.encounter?.outcome !== "searching" || at < line.bite || at > line.end) return result({ type: "stale" });
      const { food, baited = false } = line.encounter;
      const synced = worldNow(at);
      const shy = Object.fromEntries(Object.entries(ledger.shy).map(([key, until]) => [key, until + synced - at]));
      const plan = planEncounter(site, line.target, synced - SPLASH_MS, food, baited, shy, ledger.baitLosses?.[site] ?? 0,
        ledger.upgraded, action.localWater, random, action.habitat, line.bite !== line.started + SPLASH_MS, ledger.replacements);
      const elapsed = at - SPLASH_MS - line.started;
      const cast = plan.dry
        ? waitingLine(id, site, line.target, line.started, food, baited, at + SEARCH_MS, plan.encounter.frightened)
        : { ...line, ...plan, bite: plan.bite + (at - synced), end: plan.end + (at - synced),
            encounter: { ...plan.encounter, notice: elapsed + plan.encounter.notice, arrival: elapsed + plan.encounter.arrival } };
      return result({ type: "cast" }, { ...ledger, cast });
    }
    case "retract":
    case "reel": {
      const cast = ledger.cast;
      if (!cast || cast.id !== action.id || cast.site !== action.site) return result({ type: "stale" });
      const next = { ...ledger, cast: null, baitLosses: settleBaitLoss(ledger, action.at), ...finishShadow(ledger, action.at) };
      if (cast.dry) return result({ type: "retracted" }, next);
      if (action.at < cast.bite) return result({ type: "early" }, next);
      if (cast.encounter?.outcome === "stolen") return result({ type: "stolen" }, next);
      if (action.at > cast.end) return result({ type: "late" }, next);
      if (action.type === "retract") return result({ type: "retracted" }, next);
      const fish = cast.fish;
      if (!fish) return result({ type: "stale" }, next);
      const round = ledger.tourney;
      const eligible = Boolean(cast.lure) && round && round.site === cast.site && action.at <= round.end
        && (cast.started ?? 0) >= round.end - TOURNEY_LENGTH;
      return result({ type: "caught", fish }, {
        ...next, records: { ...ledger.records, [fish]: updateRecord(ledger.records?.[fish],
          specimen(fish, cast.shadow, cast.school ?? cast.started ?? action.at, cast.encounter?.generation)) }, basket: { ...ledger.basket, [fish]: ledger.basket[fish] + 1 },
        discovered: { ...ledger.discovered, [fish]: (ledger.discovered[fish] ?? 0) + 1 },
        tourney: eligible ? { ...round, count: round.count + 1 } : round,
      });
    }
    case "buyBait": {
      const offer = BAIT_OFFERS[action.item ?? "pack"];
      if (ledger.coins < offer.price) return result({ type: "poor" });
      return result({ type: "baitBought" }, { ...ledger, coins: ledger.coins - offer.price, bait: ledger.bait + offer.quantity });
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
