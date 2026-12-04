/** The Grand Hall's northern fishing pier, just east of the bell tower. */
export const HALL_PIER = { x: 16, z: -79.2, approachZ: -67.5, width: 2.5, angle: Math.PI / 2 } as const;

/** Follow the path straight from the plaza to the front beach. */
export const HALL_FRONT_PIER = { x: -2.5, z: 50.3, approachZ: 37.5, width: 2.5, angle: -Math.PI / 2 } as const;

export const HALL_PIERS = [HALL_PIER, HALL_FRONT_PIER] as const;
export type HallPier = (typeof HALL_PIERS)[number];
