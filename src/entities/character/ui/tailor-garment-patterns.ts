import * as THREE from "three";
import { bands, shell, TailorPattern, wrapAngle, type Surface } from "./tailor-pattern";

const tau = Math.PI * 2;
const wave = (x: number) => 0.5 + 0.5 * Math.cos(x);
const c = (hex: string) => new THREE.Color(hex);

function button(p: TailorPattern, s: Surface, a: number, t: number, color: string, size = 0.018) {
  p.bead(s(a, t, 0.017), [size, size, 0.01], color, "metal", [0, a, 0]);
}

function leaf(
  p: TailorPattern,
  s: Surface,
  a: number,
  t: number,
  w: number,
  h: number,
  lean: number,
  color: string,
  offset = 0.012,
) {
  p.inset(
    s,
    (v) => {
      const x = a + lean * v,
        width = w * Math.sin(Math.PI * v);
      return [x - width, x + width, t + h * v];
    },
    color,
    offset,
    "cloth",
    6,
  );
}

function bows(p: TailorPattern, s: Surface, a: number, t: number, color: string, edge: string, width = 0.32) {
  for (const side of [-1, 1]) {
    p.inset(
      s,
      (v) => {
        const a0 = a + side * 0.022,
          a1 = a + side * (width + Math.sin(Math.PI * v) * 0.035);
        const center = t + (v - 0.5) * 0.24;
        return [Math.min(a0, a1), Math.max(a0, a1), center];
      },
      color,
      0.026,
    );
    p.stitch((u) => s(a + side * (0.035 + u * (width - 0.035)), t + (u - 0.1) * 0.057, 0.036), 7, 0.005, edge);
  }
  p.bead(s(a, t, 0.037), [0.048, 0.039, 0.023], edge, "cloth", [0, a, 0]);
}

function sailor(p: TailorPattern) {
  const r = bands(0.517, 0.537, 0.527, 0.52, 0.513);
  const body = shell(
    (a) => 0.258 + 0.008 * Math.cos(a * 4),
    (a) => 0.699 + 0.04 * wave(a - Math.PI),
    (_a, t) => r(t),
  );
  p.garment(body, "#1c4260");
  p.band(body, 0.03, 0.065, "#c3d5d6");
  const collar = shell(
    (a) => {
      const b = Math.abs(wrapAngle(a));
      if (b < 1.2) return 0.511 + 0.143 * Math.min(1, b / 0.91);
      return 0.643 - 0.152 * THREE.MathUtils.smoothstep(b, 1.42, 1.8);
    },
    (a) => 0.731 + 0.025 * (1 - Math.cos(a)) * 0.5,
    (_a, t) => 0.539 - 0.03 * t,
  );
  p.garment(collar, "#e9e4d0");
  p.band(collar, 0.1, 0.19, "#2a6078", 0.005);
  p.band(collar, 0.27, 0.31, "#477b88", 0.005);
  p.inset(body, (v) => [-0.078 * (1 - v * 0.57), 0.078 * (1 - v * 0.57), 0.27 + 0.32 * v], "#d57858", 0.034);
  p.bead(body(0, 0.608, 0.033), [0.037, 0.03, 0.018], "#ed9f73", "cloth");
  p.rim(body, 0.007, 0.007, "#284d64");
  // An anchor can be read from behind as the player walks.
  const a = Math.PI;
  p.stitch((u) => collar(a, 0.37 + 0.32 * u, 0.011), 7, 0.006, "#47718a");
  p.stitch((u) => collar(a + (u - 0.5) * 0.23, 0.49, 0.012), 7, 0.006, "#47718a");
  p.stitch((u) => collar(a + (u - 0.5) * 0.3, 0.38 + 0.15 * (2 * u - 1) ** 2, 0.012), 10, 0.006, "#47718a");
  p.stitch(
    (u) => collar(a + 0.032 * Math.sin(tau * u), 0.729 + 0.054 * Math.cos(tau * u), 0.01),
    12,
    0.005,
    "#47718a",
    "cloth",
    true,
  );
}

function frock(p: TailorPattern) {
  const r = bands(0.638, 0.61, 0.568, 0.529, 0.523, 0.522, 0.513);
  const dress = shell(
    (a) => 0.155 + 0.014 * Math.cos(a * 14),
    (a) => 0.67 + 0.04 * (1 - Math.cos(a)) * 0.5,
    (a, t) => r(t) + 0.017 * wave(a * 14) * (1 - t) ** 2,
  );
  const pink = c("#f5a483"),
    rose = c("#dc796b");
  p.garment(dress, (u, v) => pink.clone().lerp(rose, 0.32 * wave(u * tau * 14) * (1 - v)), 84, 12);
  p.band(dress, 0.012, 0.062, "#f6dfb8");
  p.band(dress, 0.46, 0.56, "#c96c64", 0.009);
  p.rim(dress, 0.55, 0.006, "#f8c4a1", 0.012);
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14;
    p.stitch((u) => dress(a - 0.105 + 0.21 * u, 0.115 + 0.035 * (2 * u - 1) ** 2, 0.006), 7, 0.0045, "#ffe2bf");
  }
  for (const side of [-1, 1])
    p.inset(
      dress,
      (v) => {
        const mid = side * (0.31 + 0.26 * v),
          breadth = 0.26 * Math.sin(Math.PI * v * 0.87) + 0.035;
        return [mid - breadth, mid + breadth, 0.78 + 0.22 * v];
      },
      "#fff0d1",
      0.011,
    );
  bows(p, dress, Math.PI, 0.53, "#c96c64", "#edac89");
  for (const t of [0.69, 0.8]) button(p, dress, 0, t, "#e6ba79", 0.014);
}

function haori(p: TailorPattern) {
  const r = bands(0.568, 0.553, 0.54, 0.529, 0.517);
  const coat = shell(
    (a) => 0.193 + 0.025 * Math.cos(a) + 0.012 * Math.cos(4 * a),
    (a) => 0.698 + 0.054 * wave(a - Math.PI),
    (a, t) => r(t) + 0.011 * (1 - t) * wave(a * 8),
  );
  p.garment(coat, "#274d4a");
  p.band(coat, 0.015, 0.053, "#79998a");
  p.inset(coat, (v) => [-0.12 - v * 0.84, 0.065 - v * 0.84, 0.16 + 0.84 * v], "#b5b491", 0.01);
  p.inset(coat, (v) => [-0.13 + 1.05 * v, 0.12 + 1.05 * v, 0.11 + 0.89 * v], "#87a594", 0.016);
  p.stitch((u) => coat(-0.094 + 1.05 * u, 0.11 + 0.88 * u, 0.026), 20, 0.006, "#d3c397");
  p.band(coat, 0.305, 0.386, "#415e59", 0.028);
  p.rim(coat, 0.35, 0.009, "#b4a477", 0.03);
  // Individual strands grow from the hem in loosely grouped embroidered fronds.
  for (const base of [-2.53, -1.87, -0.47, 1.44, 2.68]) {
    p.stitch((u) => coat(base + 0.07 * Math.sin(u * 4), 0.09 + 0.27 * u, 0.013), 11, 0.006, "#97b69a");
    for (let i = 0; i < 3; i++) {
      const root = base + 0.07 * Math.sin((i + 0.5) * 1.1),
        t = 0.11 + i * 0.068;
      leaf(p, coat, root, t, 0.03, 0.074, -0.105, "#b8c294");
      leaf(p, coat, root, t + 0.014, 0.03, 0.08, 0.094, "#8eb6a1");
    }
  }
  button(p, coat, 0.13, 0.355, "#cdb67a");
}

function slicker(p: TailorPattern) {
  const r = bands(0.568, 0.553, 0.538, 0.528, 0.519);
  const coat = shell(
    (a) => 0.197 + 0.023 * wave(a),
    (a) => 0.707 + 0.033 * wave(a - Math.PI),
    (a, t) => r(t) + 0.008 * (1 - t) * wave(8 * a),
  );
  p.garment(coat, "#dfad30");
  p.band(coat, 0.045, 0.068, "#bd8727");
  p.inset(coat, (v) => [-0.077, 0.075, 0.02 + 0.925 * v], "#edbd42", 0.012);
  for (const v of [0.18, 0.39, 0.61, 0.81]) button(p, coat, -0.015, v, "#665649", 0.015);
  for (const a of [-0.74, 0.74]) {
    p.inset(coat, (v) => [a - 0.2 + 0.022 * v, a + 0.2 - 0.022 * v, 0.24 + 0.21 * v], "#d29b29", 0.015);
    p.inset(coat, (v) => [a - 0.218, a + 0.218, 0.403 + 0.073 * v], "#f3c650", 0.022);
    p.stitch((u) => coat(a - 0.19 + u * 0.38, 0.246, 0.022), 9, 0.004, "#aa7c2c");
    button(p, coat, a, 0.435, "#80663f", 0.009);
  }
  // The folded hood gathers below the back of the head. Its open mouth shows the lining.
  const hood = shell(
    (a) => 0.6 - 0.108 * wave(a - Math.PI),
    (a) => 0.734 + 0.065 * wave(a - Math.PI),
    (a, t) => 0.532 + 0.062 * wave(a - Math.PI) * Math.sin(Math.PI * t) + 0.027 * t,
  );
  p.panel((u, v) => hood(0.97 + u * (tau - 1.94), v), "#ebbd42", 52, 9);
  p.stitch((u) => hood(0.97 + u * (tau - 1.94), 1, 0.001), 44, 0.017, "#8b793f");
  p.stitch((u) => hood(0.97 + u * (tau - 1.94), 0.95, 0.009), 44, 0.008, "#ffe08a");
  for (const a of [-0.36, 0.36]) {
    p.stitch((u) => coat(a + 0.045 * Math.sin(u * 3), 0.94 - 0.18 * u, 0.021), 8, 0.006, "#e9dac1");
    p.bead(coat(a + 0.006, 0.76, 0.025), [0.011, 0.02, 0.01], "#5e6056", "metal");
  }
}

function maestro(p: TailorPattern) {
  const r = bands(0.585, 0.553, 0.53, 0.519, 0.514);
  const coat = shell(
    (a) => {
      const back = wave(a - Math.PI),
        split = Math.exp(-((Math.abs(wrapAngle(a - Math.PI)) / 0.2) ** 2));
      return 0.36 - 0.22 * back ** 2 + 0.102 * split + 0.012 * Math.cos(3 * a);
    },
    (a) => 0.724 + 0.017 * wave(a - Math.PI),
    (a, t) => r(t) + 0.009 * (1 - t) * wave(a * 6),
  );
  p.garment(coat, "#702d44");
  p.rim(coat, 0.007, 0.008, "#ae805c");
  p.inset(coat, (v) => [-0.025 - 0.405 * v, 0.025 + 0.405 * v, 0.18 + 0.82 * v], "#e8d7bd", 0.013);
  for (const side of [-1, 1]) {
    p.inset(
      coat,
      (v) => {
        const mid = side * (0.075 + 0.59 * v),
          w = 0.032 + 0.128 * Math.sin(Math.PI * v) + 0.056 * (v > 0.63 ? 1 : 0);
        return [mid - w, mid + w, 0.22 + 0.78 * v];
      },
      "#492b43",
      0.024,
    );
    p.stitch((u) => coat(side * (0.046 + 0.51 * u), 0.24 + 0.74 * u, 0.035), 17, 0.006, "#d0a864", "metal");
    for (const t of [0.31, 0.5, 0.68]) button(p, coat, side * 0.41, t, "#debd76", 0.014);
  }
  for (const t of [0.33, 0.52]) {
    p.stitch((u) => coat(-0.41 + 0.82 * u, t - 0.15 * Math.sin(Math.PI * u), 0.034), 18, 0.009, "#e4b85e", "metal");
  }
  p.band(coat, 0.055, 0.083, "#7e3750");
  for (const a of [Math.PI - 0.42, Math.PI + 0.42]) button(p, coat, a, 0.61, "#d3a85e", 0.022);
  p.stitch((u) => coat(Math.PI - 0.42 + 0.84 * u, 0.61 - 0.06 * Math.sin(Math.PI * u), 0.015), 15, 0.013, "#492b43");
}

function cloud(p: TailorPattern) {
  const bluish = c("#bed0df"),
    pearl = c("#f0eadb");
  const cape = (layer: number) => {
    const bottom = (a: number) =>
      0.354 + 0.131 * Math.cos(a) + layer * 0.087 - 0.022 * wave(a * (11 + layer) + layer * 0.9);
    const top = (a: number) => 0.716 + 0.032 * wave(a - Math.PI) + layer * 0.008;
    return shell(
      bottom,
      top,
      (a, t) => 0.518 + 0.078 * (1 - t) + 0.015 * (1 - t) * wave((11 + layer) * a + layer * 0.9) + layer * 0.008,
    );
  };
  for (let i = 0; i < 3; i++) {
    const capeLayer = cape(i);
    p.garment(
      capeLayer,
      (u, v) => bluish.clone().lerp(pearl, 0.29 + 0.19 * i + 0.11 * Math.sin(u * tau * 11) * (1 - v)),
      78,
      7,
    );
    p.rim(capeLayer, 0.009, 0.007, i === 2 ? "#fbf4db" : "#e9e4dc");
  }
  const top = cape(2);
  for (const a of [-2.53, -1.73, -0.88, 0.88, 1.73, 2.53]) {
    p.stitch((u) => top(a + 0.061 * u, 0.025 + 0.34 * u, 0.01), 7, 0.004, "#d6d8cb");
  }
  p.bead(top(0, 0.32, 0.018), [0.051, 0.04, 0.025], "#b99d60");
  p.bead(top(0, 0.32, 0.038), [0.032, 0.029, 0.012], "#91c2c7", "light");
}

function kimono(p: TailorPattern) {
  const r = bands(0.548, 0.548, 0.545, 0.528, 0.515);
  const robe = shell(
    (a) => 0.164 + 0.02 * wave(a) + 0.012 * Math.cos(3 * a),
    (a) => 0.716 + 0.02 * wave(a - Math.PI),
    (a, t) => r(t) + 0.009 * (1 - t) * wave(a * 7),
  );
  p.garment(robe, "#584461");
  p.inset(robe, (v) => [-0.51 + 0.055 * v, 0.45 + 0.015 * v, 0.016 + 0.65 * v], "#926478", 0.008);
  p.inset(robe, (v) => [-0.21 - 0.75 * v, -0.07 - 0.75 * v, 0.43 + 0.57 * v], "#daae98", 0.012);
  p.inset(robe, (v) => [-0.57 + 1.48 * v, -0.39 + 1.48 * v, 0.17 + 0.83 * v], "#edd5ab", 0.018);
  p.band(robe, 0.39, 0.59, "#bb6857", 0.026);
  p.band(robe, 0.455, 0.492, "#f4b672", 0.032, "light");
  bows(p, robe, Math.PI, 0.5, "#bd6758", "#f0ad71", 0.43);
  for (const [a, t] of [
    [-0.92, 0.18],
    [-0.81, 0.26],
    [-1.28, 0.13],
    [0.76, 0.16],
    [1.02, 0.22],
    [2.29, 0.24],
    [2.52, 0.15],
    [-2.36, 0.22],
  ]) {
    for (let i = 0; i < 5; i++) {
      const angle = (i * tau) / 5;
      leaf(p, robe, a, t, 0.019, Math.cos(angle) * 0.065, Math.sin(angle) * 0.095, "#c18c8d", 0.013);
    }
    p.bead(robe(a, t, 0.018), [0.01, 0.009, 0.005], "#ecc993", "metal", [0, a, 0]);
  }
}

function aurora(p: TailorPattern) {
  const hem = (a: number) => 0.23 + 0.122 * Math.cos(a + 0.5) + 0.043 * Math.cos(5 * a + 0.72);
  const r = bands(0.633, 0.602, 0.565, 0.534, 0.518);
  const robe = shell(
    hem,
    (a) => 0.724 + 0.05 * wave(a - Math.PI),
    (a, t) => r(t) + (1 - t) * 0.021 * wave(7 * a + 2.5 * t),
  );
  const teal = c("#65cfc4"),
    navy = c("#344c73"),
    plum = c("#846d9e");
  p.garment(
    robe,
    (u, v) => {
      const fold = wave(u * tau * 3 + 3 * v + 0.7 * Math.sin(u * tau * 2));
      return navy
        .clone()
        .lerp(plum, 0.75 * wave(u * tau - 2 * v))
        .lerp(teal, (1 - v * 0.51) * fold ** 2 * 0.91);
    },
    90,
    18,
  );
  p.band(robe, 0.016, 0.05, (u) => plum.clone().lerp(teal, wave(u * tau * 3)), 0.006, "light");
  for (const side of [-1, 1]) {
    p.inset(
      robe,
      (v) => {
        const mid = side * (1.94 - 0.65 * v + 0.19 * Math.sin(Math.PI * v));
        const w = 0.008 + 0.038 * Math.sin(Math.PI * v);
        return [mid - w, mid + w, 0.1 + 0.77 * v];
      },
      "#a0d9cb",
      0.009,
      "light",
    );
  }
  const yoke = shell(
    (a) => 0.62 + 0.065 * Math.cos(2 * a + Math.PI),
    (a) => 0.739 + 0.024 * wave(a - Math.PI),
    (_a, t) => 0.568 - 0.044 * t,
  );
  p.garment(yoke, "#455678");
  p.rim(yoke, 0.01, 0.007, "#b4c5cc", 0.006, "metal");
  for (const [a, t] of [
    [-1.2, 0.42],
    [-2.15, 0.56],
    [0.54, 0.34],
    [0.77, 0.43],
    [1.05, 0.29],
    [2.52, 0.49],
    [2.8, 0.31],
  ]) {
    p.inset(
      robe,
      (v) => {
        const w = 0.026 * (1 - Math.abs(2 * v - 1));
        return [a - w, a + w, t + (v - 0.5) * 0.065];
      },
      "#e6e3ce",
      0.012,
      "light",
      4,
    );
  }
  p.bead(yoke(0, 0.4, 0.014), [0.055, 0.056, 0.021], "#b6aa88");
  p.bead(yoke(0, 0.4, 0.031), [0.037, 0.044, 0.014], "#a5e6dd", "light");
}

const patterns = {
  "tide-sailor": sailor,
  "apricot-frock": frock,
  "kelp-haori": haori,
  "rain-slicker": slicker,
  "velvet-maestro": maestro,
  "cloud-cape": cloud,
  "lantern-kimono": kimono,
  "aurora-mantle": aurora,
};
export type TailorGarmentId = keyof typeof patterns;
export function makeTailorGarment(id: TailorGarmentId) {
  const pattern = new TailorPattern();
  patterns[id](pattern);
  return pattern.finish();
}
