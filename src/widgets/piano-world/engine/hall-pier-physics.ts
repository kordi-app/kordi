import { HALL_PIER } from "./hall-pier";
import type { Solid } from "./terrain";

const tipZ = HALL_PIER.z - 2.4;
const top = 0.067;

/** The pier is the single walkable opening through the Hall's northern boundary. */
export const HALL_PIER_EDGES = {
  left: HALL_PIER.x - HALL_PIER.width / 2,
  right: HALL_PIER.x + HALL_PIER.width / 2,
  tipZ,
};

export const HALL_PIER_SOLIDS: readonly Solid[] = [
  { foot: { shape: "box", x: HALL_PIER.x, z: (HALL_PIER.approachZ + tipZ) / 2, w: HALL_PIER.width,
      d: HALL_PIER.approachZ - tipZ }, bottom: -0.25, top },
  { foot: { shape: "box", x: HALL_PIER.x + 1.025, z: HALL_PIER.z, w: 0.41, d: 1.66 }, bottom: top, top: 2.1 },
];
