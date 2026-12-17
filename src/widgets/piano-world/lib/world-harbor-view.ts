import type { TailorLook } from "@/entities/character";
import { finishShadow, type FishingLedger } from "./neon-fishing";

export type FishCollection = Pick<FishingLedger, "donated" | "models" | "shy" | "replacements" | "clockOffset"> & {
  expired?: ReturnType<typeof finishShadow> & { id: string; end: number };
};
type WorldHarbor = { owned: FishingLedger["wardrobe"]["owned"]; look: TailorLook; collection: FishCollection };

const sameList = <T,>(a: readonly T[], b: readonly T[]) =>
  a === b || (a.length === b.length && a.every((item, i) => item === b[i]));

function sameLook(a: TailorLook, b: TailorLook) {
  return a.garment === b.garment && a.headwear === b.headwear && a.trinket === b.trinket;
}

function sameCooldowns(a: FishingLedger["shy"], b: FishingLedger["shy"]) {
  if (a === b) return true;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((id) => Math.abs(a[id] - b[id]) < 200);
}

function sameReplacements(a: FishingLedger["replacements"], b: FishingLedger["replacements"]) {
  if (a === b) return true;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((id) =>
    a[id].hour === b[id]?.hour && a[id].generation === b[id].generation);
}

/** Only visual data and owned items reach the world and its HUD. Wallet and basket receipts belong to their panels. */
export function selectWorldHarbor(ledger: FishingLedger | null, previous?: WorldHarbor | null): WorldHarbor | null {
  if (!ledger) return null;
  const { wardrobe, donated, models, shy, replacements, cast } = ledger;
  // Small differences in request timing are noise for the school and cooldowns.
  const clockOffset = Math.round((ledger.clockOffset ?? 0) / 250) * 250;
  const look = previous && sameLook(previous.look, wardrobe.look) ? previous.look : wardrobe.look;
  const owned = previous && sameList(previous.owned, wardrobe.owned) ? previous.owned : wardrobe.owned;
  const old = previous?.collection;
  // A missed bite expires without a network request. Preview the same change
  // that the server or guest ledger will settle on the next accepted action.
  const expired = cast?.shadow
    ? { id: cast.id, end: cast.end, ...finishShadow(ledger, cast.end) }
    : undefined;
  const collection = old && clockOffset === old.clockOffset
    && old.expired?.id === expired?.id && old.expired?.end === expired?.end
    && sameReplacements(replacements, old.replacements)
    && sameList(donated, old.donated) && sameList(models, old.models) && sameCooldowns(shy, old.shy)
    ? old : { donated, models, shy, replacements, expired, clockOffset };
  return previous?.look === look && previous.owned === owned && previous.collection === collection ? previous : { look, owned, collection };
}
