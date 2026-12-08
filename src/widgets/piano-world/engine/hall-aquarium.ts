/** Beside the piano beach path, clear of the route down to the pier. */
export const HALL_AQUARIUM = { x: 11.8, z: 27.1, width: 7.1, depth: 1.76 } as const;

export const AQUARIUM_SOLIDS = [-2.8, -1.67, -.56, .56, 1.67, 2.8].map(dx => ({
  x: HALL_AQUARIUM.x + dx, z: HALL_AQUARIUM.z, radius: .87,
}));
