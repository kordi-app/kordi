export * from "./catalog";
export type { MyCharacter } from "./model/types";
export { characterQueries } from "./api/queries";
export { getMyCharacter } from "./api/get-my-character";
export { KordiFaceSample } from "./ui/kordi-face-sample";
// The 3D models (three.js, ~900 KB) are a separate entry, "@/entities/character/three":
// the model files build geometry at module scope, so re-exporting them here would pull
// three.js into every page that only needs the catalog or the queries.
export type { KordiMotion } from "./ui/kordi-model";

export { IDLE_ROD, CATCH_BODY_FRONT, CATCH_SHOW_MS, catchPose, nibbleOffsets, placeCatch, reelLoad, reelDrag, REEL_TUGS, rodLineActive, type RodAction, type FishingMotion } from "./model/fishing-motion";
