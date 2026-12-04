export type {
  AccessoryId,
  Appearance,
  BodyColor,
  FaceId,
  HatId,
  KordiEmote,
  MyCharacter,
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
export { characterQueries } from "./api/queries";
export { getMyCharacter } from "./api/get-my-character";
// The 3D models (three.js, ~900 KB) are a separate entry, "@/entities/character/three":
// the model files build geometry at module scope, so re-exporting them here would pull
// three.js into every page that only needs the catalog or the queries.
export type { KordiMotion } from "./ui/kordi-model";
export { EMPTY_TAILOR_LOOK, TAILOR_PRICES, TAILOR_STOCK, equippedHeadwear, tailorSlot, tryTailorItem } from "./model/tailor";
export type { TailorItemId, TailorLook, TailorSlot } from "./model/tailor";

export { IDLE_ROD, type RodAction, type FishingMotion } from "./model/fishing-motion";
