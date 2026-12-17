import type { Solid } from "./terrain";

export const HALL_TAILOR = { x: -10, z: 16, customerZ: 16.8 } as const;

/** Counter and workbench heights match the fitted shop furniture. */
export const HALL_TAILOR_SOLIDS: Solid[] = [
  { foot: { shape: "box", x: HALL_TAILOR.x, z: HALL_TAILOR.z - 0.2, w: 2.92, d: 0.74 }, bottom: 0, top: 1.0, cameraFloor: 0 },
  { foot: { shape: "box", x: HALL_TAILOR.x, z: HALL_TAILOR.z - 0.92, w: 2.9, d: 0.68 }, bottom: 0, top: 1.98, cameraFloor: 0 },
];
