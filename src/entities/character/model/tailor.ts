import economy from "@/shared/config/world-economy.json";
import type { HatId } from "./types";

const { garment: garmentPrices, headwear: headwearPrices, trinket: trinketPrices } = economy;

export type GarmentId = keyof typeof garmentPrices;
export type HeadwearId = keyof typeof headwearPrices;
export type TrinketId = keyof typeof trinketPrices;
export type TailorItemId = GarmentId | HeadwearId | TrinketId;
export interface TailorLook {
  garment: GarmentId | null;
  headwear: HeadwearId | null;
  trinket: TrinketId | null;
}
/** A tailor headpiece covers the base hat until the player removes it. */
export function equippedHeadwear(hat?: HatId | null, look?: Partial<TailorLook>) {
  return look?.headwear ?? hat ?? null;
}

export type TailorSlot = keyof TailorLook;
export const EMPTY_TAILOR_LOOK: TailorLook = { garment: null, headwear: null, trinket: null };
export const TAILOR_PRICES = { ...garmentPrices, ...headwearPrices, ...trinketPrices };
export const TAILOR_STOCK = {
  garment: Object.keys(garmentPrices) as GarmentId[],
  headwear: Object.keys(headwearPrices) as HeadwearId[],
  trinket: Object.keys(trinketPrices) as TrinketId[],
};
export function tailorSlot(id: TailorItemId): TailorSlot {
  if (Object.hasOwn(garmentPrices, id)) return "garment";
  return Object.hasOwn(headwearPrices, id) ? "headwear" : "trinket";
}
export function tryTailorItem(look: TailorLook, item: TailorItemId): TailorLook {
  return { ...look, [tailorSlot(item)]: item };
}
