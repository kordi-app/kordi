import type { Solid } from "./terrain";

export const NEON_BOUNDS = { x: 35, zMin: -28, zMax: 20 };

/** Store entrances face the street (+z). Their footprints also hold up the facades. */
export const NEON_SHOPS = [
  { kind: "motel", x: 0.8, z: -13.7, w: 8.7, d: 4.8, h: 6.6 },
  { kind: "noodles", x: -22.1, z: -4.5, w: 7.8, d: 4.6, h: 3.8 },
  { kind: "records", x: 15.1, z: -14.6, w: 8.7, d: 4.8, h: 4.6 },
  { kind: "workshop", x: -30.4, z: -9.2, w: 6, d: 5, h: 5.1 },
] as const;
export type NeonShop = (typeof NEON_SHOPS)[number];

/** The quay turns east here. The pavement and fishing pier are on the land side of both rails. */
export const NEON_QUAY = { x: 21.4, z: 5.35 };

export const NEON_BUILDING_SOLIDS: readonly Solid[] = [
  ...NEON_SHOPS.map(({ x, z, w, d, h }): Solid => ({ foot: { shape: "box", x, z, w, d }, bottom: 0, top: h })),
  {
    foot: {
      shape: "box",
      x: (NEON_QUAY.x + 37) / 2,
      z: (NEON_QUAY.z - 30) / 2,
      w: 37 - NEON_QUAY.x,
      d: NEON_QUAY.z + 30,
    },
    bottom: 0,
    top: 60,
  },
];
