import { buildTerrain, type Solid } from "./terrain";

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export const creekZ = (x: number) => 9 + smooth((Math.abs(x) - 4) / 8) * Math.sin(x * 0.38) * 1.4;
export const bridgeTop = (z: number) => 0.26 + 0.26 * Math.max(0, 1 - ((z - 9) / 3.5) ** 2);

/** Both collision and the painted ground use this profile. The bridge has its own deck. */
export function bankHeight(x: number, z: number) {
  const bank = Math.abs(z - creekZ(x));
  const hill = 2 * smooth((z - 12.5) / 5.5) + 1.5 * smooth((-z - 6) / 12);
  const knoll = 2.4 * smooth(1 - Math.hypot(x + 12, z + 12) / 6);
  const verge = smooth((Math.abs(x) - 16) / 7) * (0.94 + 0.45 * Math.cos(z * 0.58));
  const land = hill + knoll + verge + smooth((-z - 19) / 10) * 2;
  const lip = 0.26 * smooth((5 - bank) / 1.6);
  return (land + lip) * smooth((bank - 1.4) / 1.6) - 0.66 * smooth((2.75 - bank) / 1.2);
}

export const villageTrees = [
  [-5.35, -0.25, 1.26],
  [5.85, 2.7, 0.88],
  [15, -7, 0.92],
  [-16.5, -8, 1.04],
  [-5, -13, 0.87],
  [11.6, -15.8, 1.13],
  [-16.2, 4.9, 1],
  [12, 3.75, 0.79],
  [7, 14.3, 1.06],
  [-7.5, 15, 0.98],
  [-13.8, 13, 0.78],
  [16, 13, 0.94],
  [-10.8, 21, 1.1],
  [10.1, 22.7, 0.97],
  [-18.8, 18, 0.96],
  [16, 21, 1.12],
  [-17.4, -18, 1],
  [-7.7, -20, 1],
  [16.5, -20, 0.87],
] as const;

export const worktables = {
  lumi: { x: -2.43, z: -5.88, top: 1.83 },
  apothecary: { x: 5.08, z: -2.73, top: 1.79 },
} as const;

const box = (x: number, z: number, w: number, d: number, top = 10): Solid => ({
  foot: { shape: "box", x, z, w, d },
  top,
  bottom: -1,
});
const millBank = (side: number): Solid => ({
  ...box(side * 11, 9, 18, 8.2, 6),
  cameraContactOnly: true,
  heightAt: (x, z) => (Math.abs(z - creekZ(x)) <= 2.54 ? 6 : Math.max(0, bankHeight(x, z))),
});
export const villageTerrain = buildTerrain([
  { ...box(0, 0, 44, 50, 5), baseFloor: true, heightAt: (x, z) => Math.max(0, bankHeight(x, z)) },
  { ...box(0, 9, 3.9, 7, 0.52), heightAt: (_, z) => bridgeTop(z) },
  millBank(-1),
  millBank(1),
  ...Object.values(worktables).map(({ x, z, top }): Solid => ({
    foot: { shape: "circle", x, z, r: 0.64 },
    top: bankHeight(x, z) + top,
    bottom: -1,
  })),
  box(-1.97, 9, 0.37, 7, 4),
  box(1.97, 9, 0.37, 7, 4),
  // The deck is level with the bank by the mill. Both sides of the axle stay clear of the bridge.
  box(-7.96, 6.95, 5.9, 0.85, 0.295),
  box(-12, -3, 6.2, 4.9),
  box(10, -4, 5.9, 4.55),
  box(-8, 5.15, 5.5, 3.96),
  box(-10, 0.8, 2.5, 1.06),
  box(-8.13, 1, 1.15, 1.06),
  box(-15.42, -0.48, 1.61, 1.69),
  box(9, 0, 2.6, 1.25),
  box(14.2, -0.45, 3.82, 2.21),
  box(7.31, 0.04, 1.48, 0.85),
  box(12.58, -4.78, 2.28, 2.28),
  box(-4.8, 1.18, 2.4, 0.64, 1.03),
  box(-12, -12, 2.4, 0.64, 4.4),
  box(1.22, -18, 1.05, 1.1),
  box(6.78, -18, 1.05, 1.1),
  ...[-1, 1].flatMap((side) =>
    Array.from({ length: 9 }, (_, i) => {
      const t = (i + 1) * 1.08;
      return box(4 + side * (2.78 + t), -18 + 0.07 * t * t, 1.09, 1.26, 3);
    }),
  ),
  ...[
    [-4.38, 3.57],
    [4.38, 3.57],
    [-3.3, -4],
    [5.2, -5.3],
    [-3, 14.69],
    [3, 14.69],
    [-12, -12.8],
  ].map(([x, z]): Solid => ({
    foot: { shape: "circle", x, z, r: 0.235 },
    top: bankHeight(x, z) + 2.3,
    bottom: 0,
    cameraContactOnly: true,
  })),
  ...villageTrees.map(([x, z, size]): Solid => ({
    foot: { shape: "circle", x, z, r: 0.42 * size },
    top: 9,
    bottom: -1,
  })),
]);
