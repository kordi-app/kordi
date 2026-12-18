import { buildTerrain, type Solid } from "./terrain";
import { WORLD_CONTRACT } from "./world-contract";
import { smooth } from "./meadow";

export const { entry: pastureEntry } = WORLD_CONTRACT.pasture;
const { bounds } = WORLD_CONTRACT.pasture;
export const pastureBounds = { x: bounds.maxAbsX, zMin: -bounds.maxAbsZ, zMax: bounds.maxAbsZ };
export const pastureGate = { x: 0, z: 25 };
export const gatepostHeight = 2.1;
// Keep the roof beyond the fence, clear of the orbit even facing south.
export const barn = { x: 14, z: pastureBounds.zMin - 10.5, scale: .82 };
export const lambHomes = [
  { x: 3.3, z: 10 },
  { x: -13, z: 5.8 }, { x: -16.6, z: 3 },
  { x: -3.6, z: -13.4 }, { x: .4, z: -16 }, { x: 4.2, z: -12.6 },
];

export const pastureTrails = [
  [[0, 27], [0, 18], [-1.3, 11], [-4, 5], [-4, 0], [-2.6, -5], [1, -9], [7, -10], [13, -14],
    [15, -18], [barn.x, -23], [barn.x, pastureBounds.zMin]],
  [[-1.3, 11], [4, 7], [10, 6], [14, 1], [13, -6], [10, -12]],
  [[-4, 5], [-9, 9], [-16, 10], [-21, 5], [-21, -4], [-15, -9], [-9, -10], [-2.6, -5]],
];

export const rails = [
  ...[-1, 1].flatMap(side => Array.from({ length: 4 }, (_, i) =>
    ({ x: side * (4.4 + i * 3), z: 24, yaw: 0 }))),
  ...Array.from({ length: 5 }, (_, i) => ({ x: 18.5, z: 12 - 3 * i, yaw: Math.PI / 2 })),
  ...Array.from({ length: 6 }, (_, i) => ({ x: i * 3 - 8, z: -22, yaw: 0 })),
  ...Array.from({ length: 4 }, (_, i) => ({ x: barn.x - 4.5 + i * 3, z: pastureBounds.zMin - .6, yaw: 0 })),
];
export const bales = [[-15, 15.8], [-16.2, 14.6], [11, 14], [12.4, 14.5], [19.4, -12.7], [20, -14.4],
  [-17, -15], [17.6, -24.7], [18.8, -23.6]];

// Gentle steps between three grazing areas. Keep the portal approach level.
export function pastureHeight(x: number, z: number) {
  const inside = smooth((19.5 - z) / 8);
  const hill = 1.65 * smooth((12 - z) / 15) + 1.5 * smooth((-z - 5) / 9);
  const wave = .21 * Math.sin(.27 * x + .12 * z) + .18 * Math.cos(.37 * z - .14 * x);
  const verge = smooth((Math.max(Math.abs(x), Math.abs(z)) - 20) / 12);
  // Even a diagonal view across the rim should clear the player's feet.
  const ridge = .8 * verge * (4.3 + Math.sin(x * .39) + Math.cos(z * .42)) * smooth((Math.abs(x) + 19 - z) / 10);
  const yard = smooth((-z - 20) / 7) * smooth((11 - Math.abs(x - barn.x)) / 6);
  return pastureEntry.y + (inside * (hill + wave) + ridge) * (1 - yard) + 3.8 * yard;
}

function solid(x: number, z: number, width: number, depth: number, height: number): Solid {
  return { foot: { shape: "box", x, z, w: width, d: depth }, bottom: 0, top: pastureHeight(x, z) + height };
}

export const pastureTerrain = buildTerrain([
  { foot: { shape: "box", x: 0, z: 0, w: 64, d: 64 }, baseFloor: true, heightAt: pastureHeight, top: 20, bottom: -1 },
  ...[-1, 1].map(side => solid(side * 2.8, pastureGate.z, .85, .85, gatepostHeight)),
  ...rails.map(({ x, z, yaw }) => solid(x, z, yaw ? .18 : 3, yaw ? 3 : .18, 1.04)),
  ...bales.map(([x, z]) => solid(x, z, 1.35, 1.2, 1.24)),
]);
