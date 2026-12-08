/** Beside the piano beach path, clear of the route down to the pier. */
export const HALL_AQUARIUM = { x: 11.8, z: 27.1, width: 7.1, depth: 1.76 } as const;

export const AQUARIUM_SOLIDS = [-2.8, -1.67, -.56, .56, 1.67, 2.8].map(dx => ({
  x: HALL_AQUARIUM.x + dx, z: HALL_AQUARIUM.z, radius: .87,
}));

/** Bound the whole swarm path (plus its wings), rather than testing every frame. */
export function aquariumSafeFlightRange(x: number, z: number, range: number, wingRadius: number) {
  const dx = Math.max(0, Math.abs(x - HALL_AQUARIUM.x) - HALL_AQUARIUM.width / 2 - .12);
  const dz = Math.max(0, Math.abs(z - HALL_AQUARIUM.z) - HALL_AQUARIUM.depth / 2 - .14);
  // The shader can travel up to 1.5 * range on each horizontal axis.
  return Math.min(range, Math.max(0, (Math.hypot(dx, dz) - wingRadius - .12) / (1.5 * Math.SQRT2)));
}
