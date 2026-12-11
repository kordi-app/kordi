/** Street doorway and the separate walkable salon interior, in world coordinates. */
export const SALON_HOUSE = { x: 8.5, z: -8.8, w: 3.8, d: 2.8, h: 3.25 };
export const SALON_DOOR = { x: SALON_HOUSE.x, z: SALON_HOUSE.z + SALON_HOUSE.d / 2 + 0.6 };
export const SALON_ROOM = {
  bounds: { x: 4.1, zMin: -3.15, zMax: 3.4 },
  entry: { x: 0, z: 1.65 },
  exit: { x: -3.1, z: 2.7 },
  mirror: { x: 0, z: -2.85 },
} as const;
