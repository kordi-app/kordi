// Appearance data for clients that do not need account queries or a Next.js runtime.
export type {
  AccessoryId,
  Appearance,
  BodyColor,
  FaceId,
  HatId,
  KordiEmote,
  PetId,
  RewardAccessoryId,
  RewardId,
} from "./model/types";
export {
  ACCESSORY_IDS,
  BODY_COLORS,
  BODY_IDS,
  DEFAULT_APPEARANCE,
  FACE_IDS,
  HAT_IDS,
  PET_IDS,
  REWARD_ACCESSORIES,
  REWARD_HATS,
  isRewardAccessory,
  isRewardHat,
} from "./model/catalog";
export { EMPTY_TAILOR_LOOK, TAILOR_PRICES, TAILOR_STOCK, equippedHeadwear, tailorSlot, tryTailorItem } from "./model/tailor";
export type { TailorItemId, TailorLook, TailorSlot } from "./model/tailor";
export {
  attackRates, starterSword, canRenderWeapon, equippedWeapon, weaponCosts,
  type AttackSpeed, type OwnedWeapon, type PlayableWeapon,
} from "./model/weapon";
