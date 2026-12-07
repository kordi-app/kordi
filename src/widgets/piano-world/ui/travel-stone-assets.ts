"use client";

import { makeSceneMeshesHook } from "./scene-mesh-kit";

export const TRAVEL_STONE_PARTS = [
  "Warp_Plinth", "Warp_Monolith", "Warp_Inlay", "Warp_Rune", "Portal_Frame", "Portal_Inlay",
] as const;
export const useTravelStoneMeshes = makeSceneMeshesHook("/world/models/travel-stones.glb", TRAVEL_STONE_PARTS);
