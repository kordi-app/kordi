import type { HatId } from "./types";

const garmentPrices = {
  "tide-sailor": 36, "apricot-frock": 54, "kelp-haori": 72, "rain-slicker": 84,
  "velvet-maestro": 114, "cloud-cape": 144, "lantern-kimono": 180, "aurora-mantle": 240,
};
const headwearPrices = {
  "shell-bonnet": 30, "buoy-cap": 24, "koi-comb": 63,
  "brass-visor": 90, "orchid-fascinator": 108, "orrery-halo": 210,
};
const trinketPrices = {
  "pearl-collar": 27, "courier-satchel": 45, "tide-lantern": 81,
  "moth-wings": 165, "compass-pin": 54, "comet-ribbon": 135,
};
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
