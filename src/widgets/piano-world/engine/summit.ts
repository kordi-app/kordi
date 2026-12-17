import { SUMMIT, type Deck } from "./falls-trail";
import { SPRING, SPRING_STONES } from "./summit-water";
import type { Solid } from "./terrain";

// A level fishing deck with a continuous railing along the western end.
export const BANK: Deck = { x: -81.4, z: -46.25, w: 19.2, d: 3.2, top: SUMMIT };
type Rail = [number, number, number, number, number];
export const SUMMIT_RAILS: Rail[] = [
  [-90.88, -47.7, -71.8, -47.7, SUMMIT],
  [-90.88, -44.8, -71.8, -44.8, SUMMIT],
  [-90.88, -47.7, -90.88, -44.8, SUMMIT],
];
const rail = ([x, z, u, v, y]: Rail): Solid => ({
  foot: { shape: "box", x: (x + u) / 2, z: (z + v) / 2, w: Math.abs(x - u) + 0.1, d: Math.abs(z - v) + 0.1 },
  bottom: y - 0.1,
  top: y + 0.87,
});
export const SUMMIT_SOLIDS: Solid[] = [
  // The pond sits on the ridge, with the beach path still open below it.
  {
    foot: { shape: "circle", x: SPRING.x, z: SPRING.z, r: SPRING.rx + 0.1 },
    top: SPRING.level - 0.18, platform: true,
    bottom: 10.4,
  },
  // The rim runs beyond the pond over the lower trail.
  ...SPRING_STONES.map(({ x, z, h, size }): Solid => ({
    foot: { shape: "circle", x, z, r: size * 0.86 },
    top: SPRING.level + h + 0.16,
    cameraFloor: SUMMIT,
    bottom: 10.4,
  })),
  { foot: { shape: "box", x: BANK.x, z: BANK.z, w: BANK.w, d: BANK.d }, top: BANK.top, platform: true, bottom: 10.4 },
  ...SUMMIT_RAILS.map(rail),
];
