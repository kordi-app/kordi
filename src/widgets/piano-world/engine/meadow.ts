import { WORLD_CONTRACT } from "./world-contract";
import { buildTerrain, type Solid } from "./terrain";

const { bounds, entry } = WORLD_CONTRACT.meadow;
export const meadowBounds = { x: bounds.maxAbsX, zMin: -bounds.maxAbsZ, zMax: bounds.maxAbsZ };
export const entrance = entry;
export const windmill = { x: -17, z: 5 };
export const pond = { x: 18.1, z: 7, width: 8.1, depth: 6.2, level: 1.1 };
export const clearings = [
  { x: 0, z: 4, r: 8.6 },
  { x: 3, z: -18, r: 7.1 },
];

export function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}
function lakeAxis(z: number) {
  return pond.x + 1.1 * Math.sin((z - pond.z) * 0.56);
}
export function shore(x: number, z: number) {
  const u = (x - lakeAxis(z)) / pond.width,
    v = (z - pond.z) / pond.depth;
  return Math.sqrt(u * u + v * v) - 1;
}
function mound(x: number, z: number, radius: number) {
  return smooth(1 - (x * x + z * z) / (radius * radius));
}
export function fieldHeight(x: number, z: number) {
  const rim = smooth((Math.max(Math.abs(x), Math.abs(z)) - 29) / 19);
  const grass =
    1.83 +
    0.46 * Math.cos(x * 0.21 + z * 0.23) +
    0.26 * Math.sin(z * 0.41 - x * 0.1) +
    4.3 * smooth((z - 14) / 19) +
    3.85 * mound(x + 18, z - 5, 15) +
    3.3 * mound(x - 25, z + 17, 19) +
    2.1 * mound(x + 23, z + 23, 15) +
    1.25 * mound(x - 2, z + 18, 19) +
    9 *
      rim *
      (1 - smooth((z - 35) / 9) * smooth((17 - Math.abs(x)) / 8)) *
      (0.84 + 0.32 * Math.cos(x * 0.24 + z * 0.11) + 0.16 * Math.sin(z * 0.37));
  let h = grass;
  for (let i = 0; i < clearings.length; i++) {
    const c = clearings[i];
    h += (1.66 + i * 1.16 - h) * smooth((c.r + 3 - Math.hypot(x - c.x, z - c.z)) / 5);
  }
  h += (5.75 - h) * smooth((7.2 - Math.hypot(x - windmill.x, z - windmill.z)) / 4);
  const d = shore(x, z);
  const bank = pond.level + 0.77 * Math.sin(Math.max(-1.5, Math.min(1.5, d * 3.4)));
  return bank + (h - bank) * smooth(d / 0.75);
}

export const trails = [
  [
    [0, 39],
    [0, 32],
    [-1, 25],
    [0, 19],
    [-2, 13],
  ],
  [
    [-2, 13],
    [-7, 12],
    [-12, 10],
    [-17, 8.3],
    [-22, 8],
    [-25, 2],
    [-23, -5],
    [-17, -9],
    [-9, -11],
    [-3, -12],
    [4, -10],
  ],
  [
    [-2, 13],
    [4, 16],
    [11, 18],
    [18, 17],
    [24, 14],
    [28.7, 11],
    [29, 7],
    [26, -1],
    [18, -5],
    [11, -9],
    [4, -10],
  ],
  [
    [-23, -5],
    [-29, -13],
    [-27, -22],
    [-19, -26],
    [-11, -26],
    [-4, -23],
  ],
  [
    [18, -5],
    [22, -12],
    [25, -19],
    [21, -25],
    [16, -27],
    [9, -24],
  ],
];
const lanes = trails.flatMap((line) =>
  line.slice(1).map(([bx, bz], i) => {
    const [x, z] = line[i],
      dx = bx - x,
      dz = bz - z;
    return { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz) };
  }),
);
export function pathDistance(x: number, z: number) {
  let min = 1e4;
  for (const s of lanes) {
    const a = x - s.x,
      b = z - s.z;
    const f = Math.max(0, Math.min(1, (a * s.dx + b * s.dz) * s.inv));
    min = Math.min(min, (a - s.dx * f) ** 2 + (b - s.dz * f) ** 2);
  }
  return Math.sqrt(min) - 1.18 - 0.19 * Math.sin(x * 2 + z * 0.7) - 0.11 * Math.sin(z * 3);
}

type Prop = { kind: string; x: number; z: number; size: number; angle: number; radius: number };
export const landmarks: Prop[] = [];
function place(kind: string, x: number, z: number, size: number, radius: number, angle = 0) {
  landmarks.push({ kind, x, z, size, angle, radius: radius * size });
}
place("Mill", windmill.x, windmill.z, 1, 2.76);
for (const side of [-1, 1]) place("Lamp", side * 2.87, 35, 1, 0.57);
for (const side of [-1, 1]) {
  for (let i = 1; i <= 7; i++)
    place("Wall", side * (2.87 + i * 1.07), 35 - 0.059 * i * i, 1, 0.49, side * i * 0.094);
}
place("Bloom", 10.4, 20.5, 1.04, 0.59, 1.4);
place("Bloom", -11, -21, 1.17, 0.59, 0.4);
place("Bloom", 28, -9, 0.86, 0.59, -2);
for (const [x, z, s] of [
  [-9.1, 31, 1.04],
  [6.9, 31, 1],
  [-21.5, 19, 1.16],
  [-16, -4, 0.94],
  [9.7, -4.2, 0.88],
  [26.5, 17, 0.97],
  [23, -5.7, 1.18],
  [-19, -17, 1.23],
  [-12, -14, 0.81],
  [16, -18, 0.98],
  [-5, -28, 1.14],
  [10, -28, 0.89],
]) {
  place("Oak", x, z, s, 0.46, x + z);
}

export function randomStream(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
const random = randomStream(813);
for (let i = 0; i < 592; i++) {
  const x = random() * 91 - 45.5,
    z = random() * 91 - 45.5;
  const out = Math.max(Math.abs(x), Math.abs(z));
  if (out < 29 || (Math.abs(x) < 13.6 && z > 26) || pathDistance(x, z) < 2.35) continue;
  if (landmarks.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 12)) continue;
  place(random() < 0.59 ? "Fir" : "Oak", x, z, 0.73 + random() * 0.64, 0.44, random() * 6.28);
}
for (const [cx, cz] of [
  [-5, 21],
  [-11, 7],
  [-21, 13],
  [6, 12],
  [20.6, 20.5],
  [12, -3],
  [-14, -5],
  [22, -20],
  [-1, -28],
  [-24, -17],
  [-28, 0.5],
  [19, 28],
  [-18, 23],
  [-29, 22],
  [15, -14],
  [6, -28],
  [29, 12],
  [-30, -30],
]) {
  for (let i = 0; i < 6; i++) {
    const x = cx + random() * 3 - 1.5,
      z = cz + random() * 3 - 1.5;
    const size = (i === 0 ? 1.48 : 0.35) + random() * 0.51;
    if (
      pathDistance(x, z) < size ||
      shore(x, z) < 0.11 ||
      clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + size)
    )
      continue;
    place(i % 3 === 2 ? "Pebble" : "Moss", x, z, size, 0.78, random() * 6.28);
  }
}

const water: Solid = {
  foot: {
    shape: "strip",
    x: pond.x,
    z: pond.z,
    w: pond.width * 2 + 2.3,
    d: pond.depth * 2,
    sectionAt(z) {
      const v = (z - pond.z) / pond.depth;
      return { x: lakeAxis(z), halfWidth: pond.width * Math.sqrt(Math.max(0, 1 - v * v)) };
    },
  },
  top: 9,
  bottom: -1,
  cameraContactOnly: true,
};
export const meadowTerrain = buildTerrain([
  { foot: { shape: "box", x: 0, z: 0, w: 94, d: 94 }, heightAt: fieldHeight, top: 23, bottom: -1 },
  water,
  ...landmarks.map(({ kind, x, z, radius }): Solid => ({
    foot: { shape: "circle", x, z, r: radius },
    bottom: -1,
    top: fieldHeight(x, z) + (kind === "Wall" || kind === "Moss" || kind === "Pebble" ? radius * 1.25 : 10),
  })),
]);
