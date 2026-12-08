"use client";

import type { BufferGeometry } from "three";
import { makeSceneMeshesHook } from "../scene-mesh-kit";

export const CREEK_BOULDER_PARTS = [
  "Creek_Boulder_A", "Creek_Boulder_B", "Creek_Boulder_C", "Creek_Boulder_D", "Creek_Boulder_E", "Creek_Boulder_F",
] as const;
export const CREEK_COBBLE_PARTS = [
  "Creek_Cobble_A", "Creek_Cobble_B", "Creek_Cobble_Slate", "Creek_Cobble_Quartz",
] as const;
export const PIANO_SURFROCK_PARTS = [
  "Piano_Surfrock_Ledge", "Piano_Surfrock_Fracture", "Piano_Surfrock_Worn",
] as const;

export const HALL_FALLS_PARTS = [
  "Meadow_Grass", "Meadow_Grass_Low", "Bramble", "Bramble_Low", "Slate_Boulder", "Shore_Stone",
  "Rubble_Chip", "Ravine_Cliff", "Ravine_Pool", "Cascade_Sheet", "Cascade_Impact",
  "Forest_Organ", "Forest_Organ_Mouth", "Forest_Organ_Growth",
  ...CREEK_BOULDER_PARTS, ...CREEK_COBBLE_PARTS,
  "Piano_Reef_Ridge", "Piano_Reef_Cleft", ...PIANO_SURFROCK_PARTS,
  "Coast_Pebble", "Coast_Surfrock", "Coast_Scallop", "Coast_Star", "Coast_Driftwood",
] as const;
export type HallFallsMeshes = Record<(typeof HALL_FALLS_PARTS)[number], BufferGeometry>;

export const useHallFallsMeshes = makeSceneMeshesHook("hall-falls.glb", HALL_FALLS_PARTS);
