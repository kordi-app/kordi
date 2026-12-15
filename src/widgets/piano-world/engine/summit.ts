import { SUMMIT, type Deck } from "./falls-trail";
import { SPRING, SPRING_STONES } from "./summit-water";
import type { Solid } from "./terrain";

// The fishing pier continues west, then turns south toward the pipe forest.
export const BANK: Deck = { x: -81.4, z: -46.25, w: 19.2, d: 3.2, top: SUMMIT };
export const LANDING: Deck = { x: -89.5, z: -43.575, w: 3, d: 2.15, top: SUMMIT };
export const TERRACES: Deck[] = [
  { x: LANDING.x, z: -31, w: 3, d: 3, top: 10.25 },
  { x: -73.5, z: -31, w: 3, d: 3, top: 3.75 },
];

function stairs(x: number, z: number, top: number, count: number, dx: number, dz: number) {
  const steps = Array.from({ length: count }, (_, i) => ({
    x: x + dx * (i + 0.5) * 0.5,
    z: z + dz * (i + 0.5) * 0.5,
    w: dx ? 0.5 : 3,
    d: dz ? 0.5 : 3,
    top: top - (i + 1) * 0.25,
  }));
  return { x, z, top, dx, dz, steps };
}
export const FOREST_STEPS = [
  stairs(LANDING.x, LANDING.z + LANDING.d / 2, SUMMIT, 20, 0, 1),
  stairs(TERRACES[0].x + TERRACES[0].w / 2, TERRACES[0].z, TERRACES[0].top, 26, 1, 0),
  stairs(-73.5, -29.5, 3.75, 15, 0, 1),
];

type Rail = [number, number, number, number, number];
export const SUMMIT_RAILS: Rail[] = [
  [-90.88, -47.7, -71.8, -47.7, SUMMIT],
  [-88.12, -44.8, -71.8, -44.8, SUMMIT],
  [-90.88, -47.7, -90.88, -42.5, SUMMIT],
  [-88.12, -44.8, -88.12, -42.5, SUMMIT],
];
export const FOREST_RAILS: Rail[] = [
  [-90.88, -32.35, -90.88, -29.66, TERRACES[0].top],
  [-90.82, -29.64, -88.08, -29.64, TERRACES[0].top],
  [-74.97, -32.35, -72.14, -32.35, 3.75],
  [-72.14, -32.3, -72.14, -29.53, 3.75],
];
const slab = ({ x, z, w, d, top }: Deck): Solid => ({ foot: { shape: "box", x, z, w, d }, top, bottom: top - 0.32 });
const rail = ([x, z, u, v, y]: Rail): Solid => ({
  foot: { shape: "box", x: (x + u) / 2, z: (z + v) / 2, w: Math.abs(x - u) + 0.1, d: Math.abs(z - v) + 0.1 },
  bottom: y - 0.1,
  top: y + 0.87,
});
export const SUMMIT_SOLIDS: Solid[] = [
  // The pond sits on the ridge, with the beach path still open below it.
  {
    foot: { shape: "circle", x: SPRING.x, z: SPRING.z, r: SPRING.rx + 0.1 },
    top: SPRING.level - 0.18,
    bottom: 10.4,
  },
  ...SPRING_STONES.map(({ x, z, h, size }): Solid => ({
    foot: { shape: "circle", x, z, r: size * 0.86 },
    top: SPRING.level + h + 0.16,
    bottom: 10.4,
  })),
  { ...slab(BANK), bottom: 10.4 },
  // The lip of each upper landing is the final tread when climbing back up.
  ...[LANDING, ...TERRACES].map((part, i) => {
    const { dx, dz } = FOREST_STEPS[i];
    const offset = (dx ? part.w : part.d) / 2 - 0.25;
    return { ...slab(part), stair: { dx: -dx, dz: -dz, rise: 0.25, run: 0.5, offset } };
  }),
  ...SUMMIT_RAILS.map(rail),
  ...FOREST_RAILS.map(rail),
  ...FOREST_STEPS.flatMap(({ steps, dx, dz }) =>
    steps.flatMap((step) => [
      { ...slab(step), stair: { dx: -dx, dz: -dz, rise: 0.25, run: 0.5 } },
      ...[-1, 1].map((side) =>
        slab({
          ...step,
          x: step.x + side * dz * 1.38,
          z: step.z + side * dx * 1.38,
          w: dx ? 0.5 : 0.1,
          d: dz ? 0.5 : 0.1,
          top: step.top + 0.86,
        }),
      ),
    ]),
  ),
];
