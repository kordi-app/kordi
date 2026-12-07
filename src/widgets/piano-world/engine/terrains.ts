import { CAVE_TERRAIN } from "./cave";
import { DREAM_TERRAIN } from "./dream-sea";
import { MUSICBOX_TERRAIN } from "./music-box";
import { NEON_ALLEY_SOLIDS } from "./neon-alley";
import { NEON_BUILDING_SOLIDS } from "./neon-city";
import { NEON_RELAY_SOLIDS } from "./neon-relay";
import { ISLAND_TERRAIN } from "./nature";
import { buildTerrain, type Solid, type Terrain } from "./terrain";

/** Permanent fixtures on the fish market pier. */
const marketFixtures: Solid[] = [
  { foot: { shape: "box", x: 21, z: 11.85, w: 2.8, d: 1 }, bottom: 0, top: 0.95 },
  { foot: { shape: "box", x: 27.5, z: 7.225, w: 2.1, d: 0.85 }, bottom: 0, top: 1.0 },
];

/**
 * The solid ground a region can have beyond (or instead of) the keys, by name.
 * Regions name theirs (RegionDef.terrain) rather than hold it: the island's
 * terrain is built from the regions' portals, so regions.ts can't import it.
 */
export const TERRAINS = {
  island: ISLAND_TERRAIN,
  neon: buildTerrain([...NEON_BUILDING_SOLIDS, ...NEON_RELAY_SOLIDS, ...NEON_ALLEY_SOLIDS, ...marketFixtures]),
  dream: DREAM_TERRAIN,
  cave: CAVE_TERRAIN,
  musicbox: MUSICBOX_TERRAIN,
} as const satisfies Record<string, Terrain>;

export type TerrainId = keyof typeof TERRAINS;
