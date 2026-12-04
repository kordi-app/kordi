/** Dimensions shared by the deck mesh, its walkable footprint and the gangway rails. */
const pierShape = {
  width: 4.6,
  platformWidth: 9.4,
  platformStart: -2.85,
  tip: 2.4,
  rackOffset: 4.44,
} as const;

/** The Grand Hall's northern fishing pier, just east of the bell tower. */
export const HALL_PIER = { ...pierShape, x: 16, z: -79.2, approachZ: -67.5, angle: Math.PI / 2 } as const;

/** Follow the path straight from the plaza to the front beach. */
export const HALL_FRONT_PIER = {
  ...pierShape, width: 8, platformWidth: 18, platformStart: -5.6, rackOffset: 8.74,
  x: -2.5, z: 50.3, approachZ: 37.5, angle: -Math.PI / 2,
} as const;

export const HALL_PIERS = [HALL_PIER, HALL_FRONT_PIER] as const;
export type HallPier = (typeof HALL_PIERS)[number];
