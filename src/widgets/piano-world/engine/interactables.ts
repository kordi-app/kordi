import { SALON_ROOM } from "./neon-salon";
import { HALL_TAILOR } from "./hall-tailor";
import { NEON_STOPS, type NeonStop } from "./neon-stops";
import type { RegionId } from "./regions";
import { SPAWN, WHITE_L } from "./layout";

/**
 * Things you can walk up to and use with E (or the on-screen button).
 * The cat wanders, so its position comes from the scene each frame;
 * everything else stands still.
 */
export type InteractableId = NeonStop | "lumi" | "apothecary" | "salonMirror" | "hallTailor" | "hallFishing" | "hallSpringFishing" | "hallStreamFishing" | "hallFrontFishing" | "cat" | "chordCard" | "teacher" | "musicBox" | "jukebox" | "discoBall";

export interface InteractableDef {
  id: InteractableId;
  region: RegionId;
  x: number;
  z: number;
  /** how close you need to be for the prompt to appear */
  radius: number;
  /** footprint you can't walk through (0 = walk-over, like the disco button or the cat) */
  solid: number;
}

const FRONT = WHITE_L / 2 + 2.6;

export const VILLAGERS = {
  lumi: { x: -1.15, z: -4.85 },
  apothecary: { x: 3.4, z: -2.75 },
} as const;

export const INTERACTABLES: readonly InteractableDef[] = [
  ...Object.entries(NEON_STOPS).map(([id, stop]) => ({ id: id as NeonStop, region: "neon" as const, ...stop })),
  { id: "salonMirror", region: "salon", ...SALON_ROOM.mirror, radius: 1.85, solid: 0 },
  { id: "lumi", region: "yeoul", ...VILLAGERS.lumi, radius: 2.45, solid: .86 },
  { id: "apothecary", region: "yeoul", ...VILLAGERS.apothecary, radius: 2.45, solid: 1.04 },
  { id: "hallTailor", region: "hall", x: HALL_TAILOR.x, z: HALL_TAILOR.customerZ, radius: 1.85, solid: 0 },
  // prompt radius must exceed solid + body radius (0.42) so you can reach it
  { id: "cat", region: "hall", x: SPAWN.x, z: 1.2, radius: 1.6, solid: 0 },
  { id: "musicBox", region: "cathedral", x: SPAWN.x - 5, z: FRONT, radius: 1.5, solid: 0.5 },
  { id: "jukebox", region: "lounge", x: SPAWN.x - 6, z: FRONT, radius: 1.6, solid: 0.75 },
  { id: "discoBall", region: "neon", x: SPAWN.x - 4, z: FRONT, radius: 1.8, solid: 0 },
];

export const interactablesIn = (region: RegionId) =>
  INTERACTABLES.filter((item) => item.region === region);

/** Emotes: number keys 1–4 or the emote bar. Must match the server's allow-list. */
export const EMOTES = ["wave", "clap", "dance", "sit"] as const;
export type EmoteId = (typeof EMOTES)[number];
export const EMOTE_SECONDS: Record<EmoteId, number> = { wave: 2.2, clap: 2.2, dance: 4, sit: Infinity };
export const EMOTE_ICON: Record<EmoteId, string> = { wave: "👋", clap: "👏", dance: "🎵", sit: "💤" };
