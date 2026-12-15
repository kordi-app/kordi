/** Street fixtures and walk-up activity centers, in the same coordinates as the city map. */
export const NEON_STOPS = {
  neonDispatch: { x: -12, z: 7, radius: 1.9, solid: 0.55 },
  neonNoodles: { x: -22, z: -0.35, radius: 1.9, solid: 0.45 },
  neonRecords: { x: 16, z: -10, radius: 1.9, solid: 0.45 },
  neonPier: { x: 23, z: 8, radius: 1.8, solid: 0.45 },
  neonArcade: { x: 15.9, z: 7.15, radius: 2, solid: 0.64 },
  neonFishmonger: { x: 21, z: 13.4, radius: 1.8, solid: 0 },
  neonTackle: { x: 27.5, z: 8.6, radius: 1.8, solid: 0 },
} as const;

export type NeonStop = keyof typeof NEON_STOPS;
export type NeonLandmark = "neonNoodles" | "neonRecords" | "neonPier";
export type MarketStop = "hallSpringFishing" | "hallStreamFishing" | "hallFrontFishing" | "hallFishing" | "neonFishmonger" | "neonTackle";

export function fishingSite(kind: MarketStop): "stream" | "front" | "north" | null {
  return kind === "hallSpringFishing" || kind === "hallStreamFishing" ? "stream" : kind === "hallFrontFishing" ? "front" : kind === "hallFishing" ? "north" : null;
}
