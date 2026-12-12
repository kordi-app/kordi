import {
  ACCESSORY_IDS, BODY_IDS, DEFAULT_APPEARANCE, FACE_IDS, HAT_IDS, isRewardAccessory, isRewardHat,
  type Appearance, type RewardId,
} from "@/entities/character";

/** Slots stay automatic until the guest explicitly changes them. */
export function guestHat(choices: Partial<Appearance> | null, rewards: readonly RewardId[], inCave: boolean) {
  const hat = choices?.hat;
  if (hat === null || (hat && HAT_IDS.includes(hat) && (!isRewardHat(hat) || rewards.includes(hat)))) return hat;
  if (inCave && rewards.includes("star-crown")) return "star-crown";
  return (["maestro-crown", "chrono-crown", "tide-crown", "flame-crown", "star-crown", "crown"] as const).find((id) => rewards.includes(id)) ?? null;
}

export function guestOutfit(choices: Partial<Appearance> | null, hat: Appearance["hat"], rewards: readonly RewardId[]): Appearance {
  const accessory = choices?.accessory;
  const defaultAccessory = (["gold-necklace", "musicbox-brooch"] as const).find((item) => rewards.includes(item)) ?? null;
  return {
    body: choices?.body && BODY_IDS.includes(choices.body) ? choices.body : DEFAULT_APPEARANCE.body,
    face: choices?.face && FACE_IDS.includes(choices.face) ? choices.face : DEFAULT_APPEARANCE.face,
    hat,
    accessory: accessory === null || (accessory && ACCESSORY_IDS.includes(accessory) && (!isRewardAccessory(accessory) || rewards.includes(accessory)))
      ? accessory : defaultAccessory,
    pet: rewards.includes("moon-whale") && choices?.pet !== null ? "moon-whale" : null,
  };
}

export function changedOutfitSlots(current: Appearance, next: Appearance): Partial<Appearance> {
  return Object.fromEntries(Object.entries(next).filter(([slot, value]) => current[slot as keyof Appearance] !== value));
}
