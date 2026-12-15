/** The spring is a second patch of freshwater above the west face of the cliff.
 * The server checks the same casting ledge and ellipse in HallFishingWater. */
export const SPRING = { x: -76.8, z: -51.5, rx: 4.25, rz: 3.95, level: 14.96, bank: 15.25 };
export function inSpring({ x, z }: { x: number; z: number }) {
  return ((x - SPRING.x) / (SPRING.rx - 0.3)) ** 2 + ((z - SPRING.z) / (SPRING.rz - 0.3)) ** 2 <= 1;
}
export function nearSpring(x: number, y: number, z: number) {
  return Math.abs(y - SPRING.bank) < 0.22 && Math.abs(x - SPRING.x) <= 3.6 && z >= -48.03 && z <= -45.2;
}
