"use client";

import type { BufferGeometry } from "three";
import { makeSceneMeshesHook } from "../scene-mesh-kit";

export const HALL_FALLS_PARTS = [
  "Meadow_Grass", "Meadow_Grass_Low", "Bramble", "Bramble_Low", "Slate_Boulder", "Shore_Stone",
  "Rubble_Chip", "Ravine_Cliff", "Ravine_Pool", "Cascade_Sheet", "Cascade_Impact",
  "Forest_Organ", "Forest_Organ_Mouth", "Forest_Organ_Growth",
  "Creek_Boulder_A", "Creek_Boulder_B", "Creek_Cobble_A", "Creek_Cobble_B",
  "Coast_Pebble", "Coast_Surfrock", "Coast_Scallop", "Coast_Star", "Coast_Driftwood",
] as const;
export type HallFallsMeshes = Record<(typeof HALL_FALLS_PARTS)[number], BufferGeometry>;

export const useHallFallsMeshes = makeSceneMeshesHook("/world/models/hall-falls.glb", HALL_FALLS_PARTS);
