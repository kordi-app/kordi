import { WORLD_CONTRACT } from "./world-contract";

/** The spring is a second patch of freshwater above the west face of the cliff.
 * The server checks the same casting ledge and ellipse in HallFishingWater. */
export const SPRING = { ...WORLD_CONTRACT.spring, rx: 4.25, rz: 3.95, level: 14.96, bank: 15.25 };
export function inSpring({ x, z }: { x: number; z: number }) {
  // The rim and the pier occupy part of the visible water. Reserve space for
  // the entire fish (including a bent tail) on patrol, strike and escape.
  return ((x - SPRING.x) / SPRING.swimRx) ** 2 + ((z - SPRING.z) / SPRING.swimRz) ** 2 <= 1;
}
export function nearSpring(x: number, y: number, z: number) {
  return Math.abs(y - SPRING.bank) < 0.22 && Math.abs(x - SPRING.x) <= 3.6 && z >= -48.03 && z <= -45.2;
}

// The same stones form the visible rim and its collision shapes. Their inner
// faces leave the swim ellipse plus at least 1.4 m of tail clearance.
export const SPRING_STONES = Array.from({ length: 28 }, (_, i) => {
  const a = (i * Math.PI) / 14;
  const noise = (salt: number) => {
    const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const size = 0.85 + noise(64) * 0.48;
  const h = (0.48 + 0.9 * noise(57)) * (Math.sin(a) < 0 ? 1 : 0.65);
  const x = SPRING.x + (SPRING.rx + size - 0.28) * Math.cos(a);
  const z = SPRING.z + (SPRING.rz + size - 0.28) * Math.sin(a);
  return { i, a, size, h, x, z };
}).filter(({ a }) => Math.sin(a) <= 0.78);
