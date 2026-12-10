import { BufferGeometry, Color, Float32BufferAttribute, MathUtils } from "three";
import { rayWing, wingTop, type WingSection } from "./ray-wing";
import { eyes, flankLine, forkTail, gill, midFin, pairFin, sides } from "./anatomy";
import { FishSculpt, sampleBodyRing, type Point, type Ring } from "./sculpt";

function paintedSurface(s: FishSculpt, positions: number[], colors: number[], indices: number[]) {
  const mesh = new BufferGeometry();
  mesh.setAttribute("position", new Float32BufferAttribute(positions, 3));
  mesh.setAttribute("color", new Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  s.add(mesh);
}

type Spot = readonly [u: number, v: number, radiusU: number, radiusV: number, color: string];

/** Project each pigment spot onto the skin in its own tangent plane. */
function paintSpots(s: FishSculpt, spots: Spot[], surface: (u: number, v: number) => Point, reverse = false) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const color = new Color();
  const segments = 12;
  for (const [u, v, ru, rv, pigment] of spots) {
    const center = positions.length / 3;
    color.set(pigment);
    positions.push(...surface(u, v));
    colors.push(color.r, color.g, color.b);
    for (let i = 0; i < segments; i++) {
      const angle = (2 * Math.PI * i) / segments;
      positions.push(...surface(u + ru * Math.cos(angle), v + rv * Math.sin(angle)));
      colors.push(color.r, color.g, color.b);
      const a = center + 1 + i,
        b = center + 1 + ((i + 1) % segments);
      if (reverse) indices.push(center, b, a);
      else indices.push(center, a, b);
    }
  }
  paintedSurface(s, positions, colors, indices);
}

export function oceanSunfish(s: FishSculpt) {
  const r: Ring[] = [
    [-0.61, 0.013, 0.27, 0.055],
    [-0.54, 0.015, 0.467, 0.117],
    [-0.35, 0.021, 0.599, 0.182],
    [-0.08, 0.012, 0.669, 0.239],
    [0.18, -0.006, 0.624, 0.232],
    [0.4, -0.014, 0.493, 0.204],
    [0.56, -0.025, 0.335, 0.166],
    [0.677, -0.049, 0.155, 0.116],
    [0.715, -0.062, 0.062, 0.076],
  ];
  s.body(r, "#647d89", "#cdd1bb", "#a0b2b0", (x, y, _z, up) => {
    if (Math.sin(24 * x + Math.sin(14 * y)) + Math.cos(26 * y + 2 * Math.sin(9 * x)) > 1.42 && up > -0.64)
      return "#bac6b8";
  });
  // The clavus is a scalloped rudder connecting the tips of the short rear body.
  midFin(
    s,
    [
      [-0.44, 0.47],
      [-0.565, 0.522],
      [-0.641, 0.47],
      [-0.657, 0.374],
      [-0.714, 0.318],
      [-0.697, 0.221],
      [-0.764, 0.124],
      [-0.737, 0.044],
      [-0.785, -0.045],
      [-0.746, -0.13],
      [-0.757, -0.222],
      [-0.68, -0.27],
      [-0.674, -0.355],
      [-0.61, -0.387],
      [-0.572, -0.478],
      [-0.465, -0.455],
    ],
    "#819696",
    "#b8c1ad",
  );
  midFin(
    s,
    [
      [-0.456, 0.442],
      [-0.48, 0.655],
      [-0.565, 0.934],
      [-0.602, 1.19],
      [-0.57, 1.27],
      [-0.445, 1.18],
      [-0.31, 0.963],
      [-0.14, 0.64],
      [-0.06, 0.603],
    ],
    "#627d87",
    "#9faea6",
  );
  midFin(
    s,
    [
      [-0.478, -0.403],
      [-0.496, -0.642],
      [-0.574, -0.964],
      [-0.548, -1.178],
      [-0.489, -1.159],
      [-0.319, -0.926],
      [-0.14, -0.593],
    ],
    "#778f93",
    "#a7b4a9",
  );
  for (const side of sides) {
    s.tube(
      [
        [-0.36, 0.52, 0.014 * side],
        [-0.445, 0.815, 0.013 * side],
        [-0.558, 1.175, 0.01 * side],
      ],
      [0.015, 0.011, 0.004],
      "#8fa4a1",
      6,
    );
    s.tube(
      [
        [-0.36, -0.492, 0.014 * side],
        [-0.427, -0.761, 0.013 * side],
        [-0.53, -1.112, 0.01 * side],
      ],
      [0.015, 0.011, 0.004],
      "#9eafa6",
      6,
    );
  }
  pairFin(
    s,
    [
      [0.14, -0.063, 0.233],
      [0.04, -0.029, 0.275],
      [-0.108, -0.11, 0.358],
      [-0.125, -0.196, 0.376],
      [-0.043, -0.247, 0.366],
      [0.069, -0.196, 0.31],
      [0.136, -0.129, 0.239],
    ],
    "#82999b",
  );
  gill(s, r, 0.236, 0.115, "#657f88");
  s.oval([0.689, -0.035, 0], [0.08, 0.057, 0.095], "#b5b9a7");
  s.oval([0.723, -0.079, 0], [0.05, 0.025, 0.073], "#546c73");
  s.oval([0.691, -0.122, 0], [0.067, 0.037, 0.081], "#c3c5af");
  eyes(s, r, 0.493, 0.111, 0.074, "#c8bb83");
}

export function hammerhead(s: FishSculpt) {
  const r: Ring[] = [
    [-1.1, 0.017, 0.046, 0.054],
    [-0.85, 0.023, 0.102, 0.088],
    [-0.56, 0.044, 0.16, 0.134],
    [-0.22, 0.045, 0.212, 0.192],
    [0.13, 0.042, 0.242, 0.211],
    [0.42, 0.031, 0.211, 0.187],
    [0.67, 0.014, 0.143, 0.143],
    [0.87, -0.005, 0.086, 0.132],
    [1.004, 0.002, 0.074, 0.202],
    [1.114, 0.011, 0.03, 0.12],
  ];
  s.body(r, "#586e79", "#d9d1b9", "#819494");
  midFin(
    s,
    [
      [-1.065, 0.048],
      [-1.22, 0.258],
      [-1.54, 0.462],
      [-1.72, 0.5],
      [-1.61, 0.375],
      [-1.47, 0.264],
      [-1.44, 0.204],
      [-1.3, 0.12],
      [-1.207, -0.006],
      [-1.34, -0.296],
      [-1.22, -0.25],
      [-1.055, -0.03],
    ],
    "#687d84",
  );
  midFin(
    s,
    [
      [-0.255, 0.235],
      [-0.188, 0.327],
      [-0.17, 0.529],
      [-0.204, 0.714],
      [-0.166, 0.775],
      [-0.083, 0.686],
      [0.08, 0.401],
      [0.17, 0.255],
    ],
    "#596e79",
  );
  midFin(
    s,
    [
      [-0.806, 0.093],
      [-0.842, 0.231],
      [-0.735, 0.194],
      [-0.68, 0.139],
    ],
    "#697e86",
  );
  pairFin(
    s,
    [
      [0.33, -0.018, 0.187],
      [0.2, -0.038, 0.309],
      [-0.084, -0.111, 0.61],
      [-0.23, -0.174, 0.69],
      [-0.103, -0.157, 0.42],
      [0.119, -0.104, 0.195],
    ],
    "#799093",
  );
  pairFin(
    s,
    [
      [-0.48, -0.064, 0.12],
      [-0.65, -0.097, 0.308],
      [-0.72, -0.119, 0.32],
      [-0.656, -0.129, 0.142],
    ],
    "#899b9a",
  );
  // Roll the cephalofoil from the broad nasal lobes into the narrow, forward-facing eye sockets.
  const head: WingSection[] = [
    [0, 1.146, 0.687, 0.014, 0.094],
    [0.12, 1.17, 0.748, 0.013, 0.073],
    [0.19, 1.174, 0.803, 0.012, 0.066],
    [0.26, 1.139, 0.838, 0.009, 0.056],
    [0.31, 1.146, 0.857, 0.007, 0.049],
    [0.4, 1.125, 0.873, 0.002, 0.045],
    [0.49, 1.101, 0.858, -0.004, 0.048],
    [0.58, 1.079, 0.829, -0.008, 0.052],
    [0.665, 1.026, 0.794, -0.012, 0.06],
    [0.728, 0.987, 0.792, -0.01, 0.059],
    [0.766, 0.94, 0.832, -0.006, 0.043],
    [0.786, 0.903, 0.879, -0.004, 0.017],
  ];
  const deep = new Color("#617b85"),
    flank = new Color("#91a29f"),
    ventral = new Color("#d6d0b9");
  const tint = new Color();
  for (const side of sides) {
    rayWing(s, side, head, (_x, _span, up) =>
      up > 0 ? tint.copy(flank).lerp(deep, up) : tint.copy(flank).lerp(ventral, -up),
    );
    s.oval([0.911, 0.01, 0.74 * side], [0.094, 0.063, 0.057], "#6c8185");
    s.eye([0.922, 0.017, 0.774 * side], 0.05, "#b7ab80");
    s.tube(
      [
        [0.866, 0.029, 0.783 * side],
        [0.88, 0.058, 0.78 * side],
        [0.926, 0.068, 0.778 * side],
        [0.959, 0.044, 0.777 * side],
      ],
      [0.007, 0.012, 0.012, 0.006],
      "#667d81",
      8,
    );
    // Notched nostrils sit just ahead of the eyes. The curved mouth opens beneath the neck.
    s.oval([1.021, -0.034, 0.613 * side], [0.035, 0.014, 0.026], "#4d646d");
    s.tube(
      [
        [0.769, -0.09, 0.031 * side],
        [0.803, -0.086, 0.084 * side],
        [0.849, -0.075, 0.125 * side],
        [0.888, -0.065, 0.143 * side],
      ],
      [0.01, 0.013, 0.012, 0.004],
      "#52676d",
      7,
    );
  }
  for (let i = 0; i < 5; i++) {
    const x = 0.31 + 0.052 * i,
      height = 0.133 - 0.008 * i;
    flankLine(
      s,
      r,
      [
        [x + 0.012, height + 0.009],
        [x - 0.019, height * 0.56],
        [x - 0.024, 0.015],
        [x - 0.016, -height * 0.44],
        [x + 0.014, -height * 0.74],
      ],
      "#526970",
      0.01,
    );
  }
}

const mantaSections: WingSection[] = [
  [0.09, 0.64, -0.69, 0.024, 0.113],
  [0.28, 0.64, -0.82, 0.036, 0.105],
  [0.49, 0.53, -0.83, 0.029, 0.087],
  [0.73, 0.42, -0.755, 0.013, 0.064],
  [0.99, 0.26, -0.68, 0.008, 0.05],
  [1.26, 0.069, -0.666, 0.045, 0.038],
  [1.51, -0.125, -0.709, 0.122, 0.031],
  [1.74, -0.354, -0.733, 0.237, 0.02],
  [1.9, -0.542, -0.739, 0.319, 0.01],
  [2.02, -0.738, -0.753, 0.374, 0.003],
];

/** The cephalic fin rolls inward to a visible open channel at the front of a manta. */
function cephalicFin(s: FishSculpt, side: number) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const outside = new Color("#526b76"),
    inside = new Color("#b4c2b6"),
    edge = new Color("#889f9f"),
    tint = new Color();
  const along = 12,
    around = 22,
    stride = around + 1,
    layer = (along + 1) * stride;
  const quad = (a: number, b: number, c: number, d: number, flipped: boolean) => {
    if (flipped) indices.push(a, c, b, c, a, d);
    else indices.push(a, b, c, c, d, a);
  };
  for (let inner = 0; inner <= 1; inner++) {
    for (let i = 0; i <= along; i++) {
      const t = i / along;
      const cy = 0.017 + 0.125 * t * t - 0.029 * Math.sin(Math.PI * t);
      const cz = 0.253 + 0.11 * t;
      for (let j = 0; j <= around; j++) {
        const across = j / around;
        const angle = (-0.46 + 0.36 * t + across * (1.3 + 0.36 * t)) * Math.PI;
        const ry = 0.102 - 0.046 * t - 0.013 * inner,
          rz = 0.115 - 0.044 * t - 0.013 * inner;
        const x = 0.49 + 0.493 * t + 0.041 * t * Math.cos(angle + 0.5);
        positions.push(x, cy + ry * Math.cos(angle), side * (cz + rz * Math.sin(angle)));
        tint.copy(inner ? inside : outside).lerp(edge, 0.75 * (1 - Math.sin(Math.PI * across)) + 0.15 * t);
        colors.push(tint.r, tint.g, tint.b);
        if (i && j) {
          const k = inner * layer + i * stride + j;
          quad(k - stride - 1, k - 1, k, k - stride, Boolean(inner) !== side > 0);
        }
      }
    }
  }
  for (let j = 0; j < around; j++) {
    const k = along * stride + j;
    quad(k, k + 1, k + 1 + layer, k + layer, side < 0);
  }
  for (let i = 0; i < along; i++) {
    for (const j of [0, around]) {
      const k = i * stride + j;
      quad(k, k + layer, k + stride + layer, k + stride, (j === 0) === side > 0);
    }
  }
  paintedSurface(s, positions, colors, indices);
}

export function mantaRay(s: FishSculpt) {
  const r: Ring[] = [
    [-0.87, -0.004, 0.035, 0.061],
    [-0.65, 0.013, 0.085, 0.163],
    [-0.31, 0.036, 0.144, 0.248],
    [0.07, 0.045, 0.16, 0.322],
    [0.39, 0.049, 0.151, 0.343],
    [0.59, 0.03, 0.109, 0.313],
    [0.695, 0.003, 0.049, 0.227],
  ];
  s.body(r, "#263e51", "#dcdfcd", "#53717b");
  const dorsal = new Color("#2c4456"),
    leading = new Color("#526b78"),
    ventral = new Color("#d4d9cc");
  const shoulder = new Color("#a7bab7"),
    tint = new Color();
  for (const side of sides) {
    rayWing(s, side, mantaSections, (_x, z, up, chord) => {
      if (up < 0) return tint.copy(leading).lerp(ventral, MathUtils.smoothstep(-up, 0.04, 0.64));
      return tint.copy(dorsal).lerp(leading, 0.13 + 0.55 * chord ** 3 + 0.13 * Math.sin(2.7 * z));
    });
    // A tapered shoulder marking follows the wing's airfoil without depending on its tessellation.
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 44; i++) {
      const t = i / 44,
        z = 0.245 + 0.815 * t;
      const center = 0.47 - 0.56 * t - 0.11 * t * t + 0.029 * Math.sin(Math.PI * t);
      const width = 0.105 * Math.sin(Math.PI * t) ** 0.62 * (1 - 0.38 * t);
      for (const [across, ink] of [
        [-1, 0.04],
        [-0.85, 0.73],
        [-0.42, 0.95],
        [0.32, 0.91],
        [0.76, 0.65],
        [1, 0.04],
      ]) {
        const x = center + width * across;
        positions.push(x, wingTop(mantaSections, z, x) + 0.0026, z * side);
        tint
          .copy(dorsal)
          .lerp(leading, 0.35)
          .lerp(shoulder, ink * Math.sin(t * Math.PI) ** 0.24);
        colors.push(tint.r, tint.g, tint.b);
      }
      if (i)
        for (let j = 0; j < 5; j++) {
          const k = (i - 1) * 6 + j;
          if (side > 0) indices.push(k, k + 6, k + 1, k + 6, k + 7, k + 1);
          else indices.push(k, k + 1, k + 6, k + 6, k + 1, k + 7);
        }
    }
    paintedSurface(s, positions, colors, indices);
    cephalicFin(s, side);
    // The raised orbital hood and dark spiracle sit immediately behind the feeding lobes.
    s.oval([0.511, 0.092, 0.3 * side], [0.091, 0.065, 0.071], "#455f6c");
    s.eye([0.528, 0.116, 0.352 * side], 0.044, "#b6b098");
    s.oval([0.405, 0.156, 0.235 * side], [0.066, 0.018, 0.029], "#294453", [0, 0.23 * side, -0.1]);
    s.tube(
      [
        [0.466, 0.148, 0.241 * side],
        [0.432, 0.17, 0.248 * side],
        [0.386, 0.173, 0.234 * side],
        [0.358, 0.167, 0.216 * side],
      ],
      [0.007, 0.013, 0.011, 0.004],
      "#667b81",
      6,
    );
    for (let i = 0; i < 5; i++) {
      const x = 0.3 - i * 0.082;
      s.tube(
        [
          [x + 0.012, -0.043, 0.3 * side],
          [x, -0.075, 0.247 * side],
          [x - 0.015, -0.093, 0.197 * side],
        ],
        [0.008, 0.011, 0.004],
        "#879a97",
        6,
      );
    }
  }
  s.tube(
    [
      [0.666, 0.008, -0.23],
      [0.701, -0.004, -0.137],
      [0.707, -0.012, 0],
      [0.701, -0.004, 0.137],
      [0.666, 0.008, 0.23],
    ],
    [0.022, 0.035, 0.041, 0.035, 0.022],
    "#293f49",
    12,
  );
  s.tube(
    [
      [0.664, -0.014, -0.224],
      [0.704, -0.037, -0.143],
      [0.711, -0.048, 0],
      [0.704, -0.037, 0.143],
      [0.664, -0.014, 0.224],
    ],
    [0.008, 0.015, 0.019, 0.015, 0.008],
    "#adbbb1",
    9,
  );
  midFin(
    s,
    [
      [-0.741, 0.039],
      [-0.779, 0.212],
      [-0.722, 0.199],
      [-0.565, 0.079],
    ],
    "#465e68",
  );
  s.tube(
    [
      [-0.65, 0.028, 0],
      [-0.91, 0.016, 0],
      [-1.18, -0.022, -0.014],
      [-1.47, -0.067, -0.066],
      [-1.74, -0.068, -0.126],
      [-1.97, -0.025, -0.18],
    ],
    [0.083, 0.058, 0.039, 0.028, 0.017, 0.005],
    "#536b72",
    10,
  );
}

export function whaleShark(s: FishSculpt) {
  const r: Ring[] = [
    [-1.34, 0.042, 0.053, 0.067],
    [-1.12, 0.041, 0.114, 0.116],
    [-0.84, 0.052, 0.204, 0.184],
    [-0.5, 0.065, 0.301, 0.275],
    [-0.13, 0.065, 0.364, 0.354],
    [0.28, 0.062, 0.382, 0.397],
    [0.64, 0.045, 0.341, 0.396],
    [0.91, 0.022, 0.263, 0.37],
    [1.12, -0.004, 0.174, 0.33],
    [1.255, -0.036, 0.084, 0.261],
    [1.292, -0.037, 0.047, 0.183],
  ];
  s.body(r, "#365263", "#dbe0c8", "#69858a");
  function skin(x: number, angle: number, lift = 0.0028): Point {
    const [, cy, ry, rz] = sampleBodyRing(r, x);
    return [x, cy + (ry + lift) * Math.sin(angle), (rz + lift) * Math.cos(angle)];
  }
  // Light, broken crossbars pass across the back beneath the individually shaped spots.
  const bars: number[] = [],
    barColors: number[] = [],
    barFaces: number[] = [];
  const barTint = new Color("#6d8790"),
    barEdge = new Color("#526c79"),
    color = new Color();
  for (const [x, width] of [
    [-1.08, 0.014],
    [-0.88, 0.018],
    [-0.67, 0.019],
    [-0.43, 0.022],
    [-0.18, 0.018],
    [0.075, 0.022],
    [0.326, 0.019],
    [0.51, 0.013],
  ]) {
    const first = bars.length / 3;
    for (let i = 0; i <= 36; i++) {
      const t = i / 36,
        angle = -0.18 + t * (Math.PI + 0.36);
      const drift = 0.034 * Math.sin(angle * 2.4 + x * 4) + 0.03 * Math.cos(angle * 4.2 - x);
      const alpha = Math.sin(Math.PI * t) ** 0.66;
      for (let across = -1; across <= 1; across++) {
        bars.push(...skin(x + drift + across * width * alpha, angle, 0.0009));
        color.copy(barEdge).lerp(barTint, alpha * (1 - 0.55 * Math.abs(across)));
        barColors.push(color.r, color.g, color.b);
      }
      if (i)
        for (let k = 0; k < 2; k++) {
          const p = first + (i - 1) * 3 + k;
          barFaces.push(p, p + 1, p + 3, p + 1, p + 4, p + 3);
        }
    }
  }
  paintedSurface(s, bars, barColors, barFaces);
  const spots: Spot[] = [];
  const noise = (column: number, row: number) => {
    const hash = Math.sin(column * 76.271 + row * 15.319) * 43758.5453;
    return hash - Math.floor(hash);
  };
  for (let row = 0; row < 13; row++) {
    const meridian = -0.24 + (row * (Math.PI + 0.48)) / 12;
    let x = -1.17 + 0.1 * noise(row, 18);
    for (let i = 0; x < 1.206; i++) {
      const positionNoise = noise(i + 4, row + 3),
        sizeNoise = noise(i + 15, row + 1);
      const angle = meridian + 0.105 * Math.sin(3.2 * x + 0.7 * row) + 0.1 * (positionNoise - 0.5);
      const radius = (0.014 + 0.018 * sizeNoise) * (0.68 + 0.32 * Math.sin((Math.PI * (x + 1.18)) / 2.44));
      if (!(x > 0.77 && Math.sin(angle) < 0.24) && noise(i + 41, row + 19) > 0.075) {
        spots.push([
          x,
          angle,
          radius,
          0.035 + 0.042 * sizeNoise,
          sizeNoise > 0.67 ? "#d7dac2" : positionNoise > 0.46 ? "#c6d1bb" : "#b3c4b5",
        ]);
        if (sizeNoise > 0.68 && positionNoise < 0.46)
          spots.push([x + 0.046, angle + 0.081, radius * 0.45, 0.03, "#b9c9b8"]);
      }
      x += 0.085 + 0.108 * noise(i + 7, row + 9);
    }
  }
  paintSpots(s, spots, skin);
  // The lateral keels flatten into the tail and end just behind the gill slits.
  for (const side of sides)
    for (const latitude of [0.27, 0.63]) {
      const points: Point[] = [],
        radii: number[] = [];
      for (let i = 0; i <= 22; i++) {
        const t = i / 22,
          x = -1.13 + t * 1.52;
        const angle = latitude + 0.115 * Math.sin(3.5 * t - 0.62);
        points.push(skin(x, side > 0 ? angle : Math.PI - angle, -0.001));
        radii.push(0.002 + 0.009 * Math.sin(Math.PI * t) ** 0.8);
      }
      s.tube(points, radii, "#69818a", 6);
    }
  midFin(
    s,
    [
      [-1.3, 0.065],
      [-1.47, 0.315],
      [-1.79, 0.586],
      [-1.948, 0.643],
      [-1.9, 0.531],
      [-1.66, 0.271],
      [-1.531, 0.063],
      [-1.54, -0.048],
      [-1.77, -0.39],
      [-1.67, -0.365],
      [-1.43, -0.19],
      [-1.3, 0.002],
    ],
    "#536f79",
    "#81918b",
  );
  midFin(
    s,
    [
      [-0.48, 0.335],
      [-0.537, 0.523],
      [-0.525, 0.661],
      [-0.482, 0.704],
      [-0.364, 0.622],
      [-0.144, 0.402],
      [-0.053, 0.352],
    ],
    "#526c76",
  );
  midFin(
    s,
    [
      [-0.998, 0.164],
      [-1.02, 0.309],
      [-0.959, 0.295],
      [-0.805, 0.211],
    ],
    "#627d84",
  );
  pairFin(
    s,
    [
      [0.43, -0.042, 0.37],
      [0.301, -0.048, 0.485],
      [-0.025, -0.115, 0.766],
      [-0.243, -0.153, 0.899],
      [-0.31, -0.175, 0.876],
      [-0.181, -0.169, 0.62],
      [0.031, -0.157, 0.351],
      [0.26, -0.129, 0.333],
    ],
    "#6f8a90",
  );
  pairFin(
    s,
    [
      [-0.51, -0.119, 0.238],
      [-0.687, -0.138, 0.429],
      [-0.8, -0.161, 0.466],
      [-0.79, -0.188, 0.31],
      [-0.61, -0.182, 0.209],
    ],
    "#809795",
  );
  for (let i = 0; i < 5; i++) {
    const x = 0.436 + i * 0.071,
      height = 0.184 - i * 0.009;
    flankLine(
      s,
      r,
      [
        [x + 0.01, height + 0.029],
        [x - 0.019, 0.1],
        [x - 0.031, 0.027],
        [x - 0.026, -0.064],
        [x - 0.008, -0.117],
        [x + 0.01, -height * 0.86],
      ],
      "#455f6b",
      0.01 + 0.002 * (1 - i / 4),
    );
  }
  for (const side of sides) s.eye([1.067, 0.025, 0.339 * side], 0.039, "#b3b096");
  s.oval([1.263, -0.045, 0], [0.061, 0.048, 0.245], "#627472");
  s.oval([1.29, -0.039, 0], [0.041, 0.019, 0.225], "#334853");
  s.oval([1.254, -0.087, 0], [0.055, 0.028, 0.223], "#c6c9b6");
}

export function sailfish(s: FishSculpt) {
  const r: Ring[] = [
    [-1.038, 0, 0.037, 0.046],
    [-0.81, 0.007, 0.075, 0.078],
    [-0.56, 0.022, 0.124, 0.101],
    [-0.24, 0.032, 0.183, 0.134],
    [0.035, 0.039, 0.209, 0.165],
    [0.32, 0.031, 0.216, 0.16],
    [0.545, 0.036, 0.181, 0.146],
    [0.74, 0.039, 0.107, 0.103],
    [0.884, 0.055, 0.043, 0.064],
    [1.273, 0.075, 0.024, 0.028],
    [1.592, 0.094, 0.007, 0.008],
  ];
  s.body(r, "#344e76", "#e0d9c4", "#698999");
  for (let i = 0; i < 12; i++) {
    const x = -0.77 + 0.102 * i,
      [, cy, ry] = sampleBodyRing(r, x);
    const height = ry * (0.53 + 0.14 * Math.sin(i * 1.9));
    flankLine(
      s,
      r,
      [
        [x, cy + height],
        [x - 0.018, cy + height * 0.45],
        [x - 0.012, cy + 0.005],
        [x + 0.009, cy - height * 0.55],
        [x + 0.014, cy - height],
      ],
      "#7289aa",
      0.011 + 0.007 * Math.sin((Math.PI * i) / 12),
    );
  }
  forkTail(s, -1.021, 0.426, 0.459, "#51647c", "#8d9aa1", 0.34);
  // The tall leading rays sweep back into soft scallops. Both sides follow the same billowing membrane.
  const stations = [
    [-0.84, 0.068, 0.151],
    [-0.75, 0.088, 0.264],
    [-0.64, 0.116, 0.381],
    [-0.53, 0.142, 0.474],
    [-0.413, 0.169, 0.547],
    [-0.294, 0.192, 0.617],
    [-0.17, 0.216, 0.675],
    [-0.042, 0.233, 0.725],
    [0.088, 0.239, 0.786],
    [0.204, 0.239, 0.848],
    [0.309, 0.231, 0.907],
    [0.403, 0.218, 0.924],
    [0.478, 0.203, 0.847],
    [0.546, 0.182, 0.676],
    [0.61, 0.15, 0.348],
    [0.64, 0.134, 0.15],
  ];
  const bays = stations.length - 1;
  function sailPoint(u: number, v: number, side: number, lift = 0): Point {
    const i = Math.min(bays - 1, Math.max(0, Math.floor(u))),
      across = u - i;
    const a = stations[i],
      b = stations[i + 1],
      f = u / bays,
      arch = Math.sin(Math.PI * across);
    const top = a[2] + (b[2] - a[2]) * across - arch * 0.024,
      base = a[1] + (b[1] - a[1]) * across - 0.017;
    const sweep = (0.114 + 0.19 * Math.sin(Math.PI * f) ** 0.9) * (1 - 0.45 * f) * v ** 1.32;
    const x = a[0] + (b[0] - a[0]) * across - sweep;
    const z = 0.057 * Math.sin(f * 5.3 - 0.7) * v ** 1.5 + 0.023 * arch * Math.sin(Math.PI * v * 0.88);
    return [x, base + (top - base) * v, z + side * (0.005 + 0.009 * (1 - v) + lift)];
  }
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const membrane = new Color("#406890"),
    reflected = new Color("#71a5b7"),
    border = new Color("#354e78"),
    tint = new Color();
  const across = bays * 5,
    high = 10,
    stride = high + 1,
    layer = (across + 1) * stride;
  const quad = (a: number, b: number, c: number, d: number, flipped: boolean) => {
    if (flipped) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  for (const side of sides) {
    for (let i = 0; i <= across; i++) {
      const u = i / 5,
        f = i / across,
        ripple = Math.sin(Math.PI * (u % 1));
      for (let j = 0; j <= high; j++) {
        const v = j / high;
        positions.push(...sailPoint(u, v, side));
        const light = (0.19 + 0.5 * ripple) * (0.44 + 0.48 * Math.sin(Math.PI * v)) * (0.7 + 0.3 * Math.sin(f * 2.7));
        tint
          .copy(membrane)
          .lerp(reflected, light)
          .lerp(border, 0.74 * MathUtils.smoothstep(v, 0.81, 1) + 0.27 * (1 - v) ** 3);
        colors.push(tint.r, tint.g, tint.b);
        if (i && j) {
          const k = positions.length / 3 - 1;
          quad(k - stride - 1, k - 1, k, k - stride, side < 0);
        }
      }
    }
  }
  for (let i = 0; i < across; i++)
    for (const j of [0, high]) {
      const k = i * stride + j;
      quad(k, k + stride, k + stride + layer, k + layer, j === high);
    }
  for (let j = 0; j < high; j++)
    for (const i of [0, across]) {
      const k = i * stride + j;
      quad(k, k + 1, k + 1 + layer, k + layer, i === 0);
    }
  paintedSurface(s, positions, colors, indices);
  for (const side of sides) {
    const spots: Spot[] = [];
    for (let i = 1; i < bays; i++) {
      const points: Point[] = [],
        radii: number[] = [];
      for (let step = 0; step <= 9; step++) {
        const t = step / 9;
        points.push(sailPoint(i, t, side, 0.0015));
        radii.push(0.0025 + 0.0065 * (1 - t) ** 0.67);
      }
      s.tube(points, radii, i === 11 ? "#7097ad" : "#506d8d", 7);
      if (i < 2 || i > bays - 2) continue;
      const count = i > 4 && i < 12 ? 3 : 2;
      for (let j = 0; j < count; j++) {
        const u = i - 0.53 + 0.18 * Math.sin(5.1 * i + j * 3.2);
        const v = 0.22 + 0.19 * j + 0.082 * Math.sin(4.32 * i + j * 1.7);
        spots.push([
          u,
          v,
          0.13 + 0.061 * (0.5 + 0.5 * Math.sin(i + j * 3)),
          0.025 + 0.012 * (j % 2),
          j === 0 ? "#34577f" : "#394f78",
        ]);
      }
    }
    paintSpots(s, spots, (u, v) => sailPoint(u, v, side, 0.004), side < 0);
  }
  midFin(
    s,
    [
      [-0.73, -0.074],
      [-0.775, -0.202],
      [-0.606, -0.157],
      [-0.536, -0.094],
    ],
    "#627788",
  );
  pairFin(
    s,
    [
      [0.43, -0.009, 0.152],
      [0.295, -0.024, 0.221],
      [-0.04, -0.266, 0.427],
      [-0.119, -0.329, 0.45],
      [0.073, -0.265, 0.352],
      [0.383, -0.104, 0.15],
    ],
    "#526986",
  );
  for (const side of sides)
    s.tube(
      [
        [0.43, -0.125, 0.08 * side],
        [0.19, -0.234, 0.137 * side],
        [-0.16, -0.273, 0.171 * side],
        [-0.54, -0.287, 0.186 * side],
      ],
      [0.023, 0.016, 0.009, 0.002],
      "#536b85",
      7,
    );
  gill(s, r, 0.453, 0.131, "#677e86");
  s.tube(
    [
      [0.694, -0.038, 0],
      [0.889, 0.004, 0],
      [1.023, 0.024, 0],
    ],
    [0.047, 0.027, 0.006],
    "#bbc0b0",
    9,
  );
  eyes(s, r, 0.627, 0.082, 0.058, "#d1b486");
}
