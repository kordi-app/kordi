import { pastureTerrain } from "./pasture";
import { meadowTerrain } from "./meadow";
import { villageTerrain } from "./yeoul";
import { citadelSolids } from "./citadel";
import { CAVE_TERRAIN } from "./cave";
import { DREAM_TERRAIN } from "./dream-sea";
import { MUSICBOX_TERRAIN } from "./music-box";
import { NEON_ALLEY_SOLIDS } from "./neon-alley";
import { SALON_HOUSE } from "./neon-salon";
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
  yeoul: villageTerrain,
  meadow: meadowTerrain,
  pasture: pastureTerrain,
  neon: buildTerrain([...NEON_BUILDING_SOLIDS, ...NEON_RELAY_SOLIDS, ...NEON_ALLEY_SOLIDS, ...marketFixtures,
    { foot: { shape: "box", ...SALON_HOUSE }, bottom: 0, top: SALON_HOUSE.h },
  ]),
  salon: buildTerrain([
    { foot: { shape: "box", x: 0, z: -3.03, w: 3.8, d: 0.62 }, bottom: 0, top: 1.0 },
    { foot: { shape: "circle", x: -2.65, z: -1.15, r: 0.52 }, bottom: 0, top: 1.15 },
  ]),
  dream: DREAM_TERRAIN,
  cave: CAVE_TERRAIN,
  citadel: buildTerrain(citadelSolids),
  musicbox: MUSICBOX_TERRAIN,
} as const satisfies Record<string, Terrain>;

export type TerrainId = keyof typeof TERRAINS;
