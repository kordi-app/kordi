import type { ApiSchema, AssertTrue, FitsContract } from "@/shared/api";

export type BodyColor = "cream" | "sky" | "pink" | "mint" | "lemon" | "lilac" | "cocoa";
export type HatId = "crown" | "star-crown" | "flame-crown" | "tide-crown" | "chrono-crown" | "maestro-crown" | "ribbon" | "beret" | "headphones" | "flower";
export type FaceId = "default" | "smile" | "sparkle" | "sleepy";
export type AccessoryId = "scarf" | "bowtie" | "glasses" | "gold-necklace" | "musicbox-brooch";
/** Companions that follow Kordi around (all of them earned, none chosen freely) */
export type PetId = "moon-whale";
/** Accessories discovered in the world and kept in the item bag. */
export type RewardAccessoryId = Extract<AccessoryId, "gold-necklace" | "musicbox-brooch">;
/** Anything that has to be earned before it can be worn */
export type RewardId = HatId | PetId | RewardAccessoryId;

/** How Kordi looks. Mirrors the server's AppearanceDto. */
export interface Appearance {
  body: BodyColor;
  hat: HatId | null;
  face: FaceId;
  accessory: AccessoryId | null;
  /** following along (a look from an older server may lack it: treat as none) */
  pet: PetId | null;
}

/** GET /api/characters/me */
export interface MyCharacter {
  appearance: Appearance;
  /** reward items earned: hats from jump courses, pets and the necklace from secrets */
  unlocked: RewardId[];
  weapons: ApiSchema<"OwnedWeapon">[];
}

// The server sends plain strings; the client narrows them to catalog ids. These
// fail to compile if the server DTOs gain, lose or rename a field.
type _AppearanceContract = AssertTrue<FitsContract<Appearance, ApiSchema<"AppearanceDto">>>;
type _MyCharacterContract = AssertTrue<FitsContract<MyCharacter, ApiSchema<"CharacterResponse">>>;

/** Gestures Kordi can perform (the world's emote ids). */
export type KordiEmote = "wave" | "clap" | "dance" | "sit";
