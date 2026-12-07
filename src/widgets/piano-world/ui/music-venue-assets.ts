"use client";

import type { BufferGeometry } from "three";
import { makeSceneMeshesHook } from "./scene-mesh-kit";

// Each room downloads only its own furnishings, from a common editable Blender source.
export const VENUE_MODEL_PARTS = {
  neon: ["Neon_Mural_Bevel", "Neon_Sequencer_Bed"],
  cathedral: ["Chapel_Column", "Chapel_Belfry", "Chapel_Bell", "Chapel_Alcove", "Chapel_Glass_Wall"],
  lounge: ["Jazz_Stage", "Jazz_Bass", "Jazz_Drums", "Jazz_Rhodes", "Jazz_Bar", "Jazz_Lamp", "Jazz_Record_Crate", "Jazz_Backdrop"],
} as const;
export type MusicVenueMeshes = Partial<Record<(typeof VENUE_MODEL_PARTS)[keyof typeof VENUE_MODEL_PARTS][number], BufferGeometry>>;
export const useNeonVenueMeshes = makeSceneMeshesHook("/world/models/music-neon.glb", VENUE_MODEL_PARTS.neon);
export const useCathedralVenueMeshes = makeSceneMeshesHook("/world/models/music-cathedral.glb", VENUE_MODEL_PARTS.cathedral);
export const useLoungeVenueMeshes = makeSceneMeshesHook("/world/models/music-lounge.glb", VENUE_MODEL_PARTS.lounge);
