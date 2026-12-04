import { CatmullRomCurve3, Vector3 } from "three";
import {
  TailorSculpt,
  TAU,
  brass,
  cream,
  gold,
  navy,
  radial,
  star,
  strap,
  type Point,
} from "./tailor-sculpt";

function pearlCollar(s: TailorSculpt) {
  const point = (a: number) => radial(a, 0.511, 0.757 - 0.088 * Math.cos(a), 0.91);
  s.tube(
    Array.from({ length: 48 }, (_, i) => point((i * TAU) / 48)),
    0.013,
    brass,
    "metal",
    true,
  );
  for (let i = 0; i < 30; i++) {
    const a = (i * TAU) / 30,
      r = 0.038 + 0.009 * (0.5 + 0.5 * Math.cos(a));
    s.oval(point(a), [r, r * 1.03, r], ["#f2e3d3", "#e3d1ce", "#f0ddba"][i % 3], "pearl");
  }
  s.ring([0, 0.605, 0.467], 0.027, 0.006, gold);
  s.oval([0, 0.543, 0.47], [0.049, 0.072, 0.023], gold, "metal");
  s.oval([0, 0.542, 0.492], [0.037, 0.057, 0.02], "#bc8f9b", "pearl");
  s.oval([0, 0.556, 0.51], [0.016, 0.022, 0.008], "#e6c7c3", "pearl");
  s.ring([0, 0.851, -0.46], 0.031, 0.007, gold);
}

function satchel(s: TailorSculpt) {
  const leather = "#9a5c40",
    welt = "#704530",
    flap = "#b77b52";
  strap(s, (a) => radial(a, 0.513, 0.699 - 0.275 * Math.sin(a + 0.37), 0.912), 0.068, leather, "#d0a77c");
  const p: Point = [0.311, 0.404, 0.367],
    yaw = 0.53;
  const at = (x: number, y: number, z: number): Point => [
    p[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
    p[1] + y,
    p[2] - x * Math.sin(yaw) + z * Math.cos(yaw),
  ];
  s.oval(at(0, 0, 0), [0.197, 0.155, 0.081], welt, "cloth", [0, yaw, -0.075]);
  s.oval(at(0, 0.003, 0.031), [0.189, 0.148, 0.079], leather, "cloth", [0, yaw, -0.075]);
  // The flap curls over the mouth, then folds into a pointed scallop.
  const cover = (u: number, v: number): Point => {
    const x = 0.183 * (u * 2 - 1),
      width = Math.sqrt(Math.max(0, 1 - (x / 0.189) ** 2));
    return at(
      x,
      0.106 - v * (0.122 + 0.05 * width),
      0.072 + 0.063 * Math.sin(v * Math.PI * 0.75) * width - 0.042 * (x / 0.18) ** 2,
    );
  };
  s.surface(32, 10, cover, flap);
  s.tube(
    Array.from({ length: 25 }, (_, i) => cover(i / 24, 1)),
    0.007,
    welt,
    "cloth",
  );
  for (let i = 1; i < 18; i += 2)
    s.tube([cover(i / 18, 0.87), cover((i + 0.62) / 18, 0.87)], 0.0025, "#e4bd88", "cloth");
  const badge = at(0, -0.02, 0.139);
  s.oval(badge, [0.029, 0.031, 0.011], gold, "metal", [0, yaw, 0]);
  s.oval(at(0, -0.017, 0.149), [0.01, 0.012, 0.004], "#8d643b", "metal", [0, yaw, 0]);
  for (const side of [-1, 1]) s.ring(at(side * 0.158, 0.106, 0.008), 0.033, 0.008, gold, "metal", [0, yaw, 0]);
}

function lantern(s: TailorSculpt) {
  strap(s, (a) => radial(a, 0.514, 0.558 - 0.016 * Math.cos(a), 0.91), 0.048, "#536967", "#bda575");
  const p: Point = [-0.358, 0.36, 0.364],
    [x, y, z] = p;
  s.tube(
    [
      [x, 0.632, z - 0.015],
      [x - 0.033, 0.641, z],
      [x - 0.037, 0.598, z + 0.01],
      [x, 0.574, z + 0.012],
    ],
    0.011,
    brass,
  );
  s.ring([x, 0.528, z + 0.012], 0.049, 0.009, gold);
  s.lathe(
    [x, y, z],
    [
      [0, -0.109],
      [0.067, -0.108],
      [0.08, -0.08],
      [0.064, -0.063],
      [0.054, -0.054],
    ],
    brass,
  );
  s.lathe(
    [x, y, z],
    [
      [0.068, 0.079],
      [0.088, 0.094],
      [0.088, 0.105],
      [0.04, 0.124],
      [0.027, 0.14],
      [0.022, 0.154],
      [0, 0.155],
    ],
    gold,
  );
  s.lathe(
    [x, y, z],
    [
      [0.041, -0.07],
      [0.057, -0.036],
      [0.056, 0.046],
      [0.039, 0.075],
    ],
    "#e6a459",
    "glass",
  );
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    s.tube(
      [
        [x + 0.06 * Math.cos(a), y - 0.071, z + 0.06 * Math.sin(a)],
        [x + 0.077 * Math.cos(a), y + 0.005, z + 0.077 * Math.sin(a)],
        [x + 0.069 * Math.cos(a), y + 0.086, z + 0.069 * Math.sin(a)],
      ],
      0.006,
      brass,
    );
  }
  s.ring([x, y - 0.04, z], 0.069, 0.006, gold, "metal", [Math.PI / 2, 0, 0]);
}
export function lanternFlame(s: TailorSculpt) {
  s.oval([0, 0, 0.001], [0.046, 0.077, 0.046], "#ffd58b", "glow");
  s.oval([0, -0.02, 0.022], [0.024, 0.04, 0.021], "#fff0ad", "glow");
}

function mothWings(s: TailorSculpt) {
  const root: Point = [0, 0.729, -0.422];
  s.oval(root, [0.107, 0.156, 0.053], "#726e77", "cloth");
  for (const sign of [-1, 1]) {
    // Ocelli, scalloped margins, and raised veins follow each curved silk wing panel.
    const lobes: Point[][] = [
      [
        [0.037, 0.785, -0.435],
        [0.2, 0.96, -0.445],
        [0.53, 1.215, -0.507],
        [0.747, 1.255, -0.463],
        [0.795, 1.17, -0.435],
        [0.746, 1.032, -0.462],
        [0.657, 0.922, -0.485],
        [0.494, 0.84, -0.504],
        [0.314, 0.769, -0.502],
        [0.1, 0.745, -0.47],
      ],
      [
        [0.055, 0.706, -0.446],
        [0.31, 0.81, -0.514],
        [0.555, 0.84, -0.501],
        [0.659, 0.788, -0.485],
        [0.638, 0.693, -0.495],
        [0.542, 0.606, -0.514],
        [0.584, 0.402, -0.505],
        [0.532, 0.416, -0.49],
        [0.43, 0.553, -0.491],
        [0.274, 0.565, -0.49],
        [0.102, 0.62, -0.464],
      ],
    ];
    const mirror = (p: Point): Point => [p[0] * sign, p[1], p[2]];
    lobes.forEach((outline, lobe) => {
      const center = mirror(lobe === 0 ? [0.325, 0.908, -0.545] : [0.326, 0.68, -0.55]);
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i],
          b = outline[(i + 1) % outline.length];
        s.surface(
          7,
          9,
          (u, v) => [
            center[0] + (sign * (a[0] + u * (b[0] - a[0])) - center[0]) * v,
            center[1] + (a[1] + u * (b[1] - a[1]) - center[1]) * v,
            center[2] + (a[2] + u * (b[2] - a[2]) - center[2]) * v,
          ],
          (_u, v) => (v > 0.85 ? "#83759c" : v > 0.63 ? "#a09baa" : lobe ? "#ab94ab" : "#8db5aa"),
          "pearl",
        );
      }
      s.tube(outline.map(mirror), 0.007, "#7b708c", "pearl", true);
      for (const j of lobe ? [3, 6, 9] : [3, 5, 7]) {
        const tip = mirror(outline[j]);
        const origin: Point = [sign * 0.07, lobe ? 0.68 : 0.76, -0.461];
        s.tube([origin, center, tip], 0.005, "#bbad99", "pearl");
      }
    });
    for (const [x, y, r] of [
      [0.594, 1.061, 0.071],
      [0.481, 0.691, 0.051],
    ]) {
      s.oval([sign * x, y, -0.515], [r, r * 0.78, 0.011], "#837287", "pearl");
      s.oval([sign * x, y, -0.524], [r * 0.74, r * 0.55, 0.011], "#ddc48e", "metal");
      s.oval([sign * x, y, -0.535], [r * 0.49, r * 0.39, 0.009], "#708390", "glass");
    }
  }
  s.tube(
    [
      [0, 0.623, -0.476],
      [0, 0.74, -0.49],
      [0, 0.855, -0.465],
    ],
    0.018,
    brass,
  );
}

const compassOrigin: Point = [-0.173, 0.653, 0.448];
const pin = (x: number, y: number, z: number): Point => [
  compassOrigin[0] + x * Math.cos(-0.32) + z * Math.sin(-0.32),
  compassOrigin[1] + y,
  compassOrigin[2] - x * Math.sin(-0.32) + z * Math.cos(-0.32),
];
function compass(s: TailorSculpt) {
  s.oval(pin(0, 0, -0.006), [0.135, 0.143, 0.027], brass, "metal", [0, -0.32, 0]);
  s.oval(pin(0, 0, 0.012), [0.12, 0.12, 0.02], cream, "pearl", [0, -0.32, 0]);
  s.ring(pin(0, 0, 0.026), 0.118, 0.011, gold, "metal", [0, -0.32, 0]);
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      lo = i % 4 ? 0.095 : 0.079;
    s.tube(
      [pin(lo * Math.sin(a), lo * Math.cos(a), 0.034), pin(0.108 * Math.sin(a), 0.108 * Math.cos(a), 0.032)],
      i % 4 ? 0.002 : 0.004,
      navy,
      "cloth",
    );
  }
  s.ring(pin(0, 0.146, 0), 0.024, 0.005, gold, "metal", [0, -0.32, 0]);
}
export const compassPivot = pin(0, 0, 0.039);
export function compassNeedle(s: TailorSculpt) {
  for (const sign of [-1, 1])
    s.surface(
      8,
      2,
      (u, v) => [(v - 0.5) * 0.035 * (1 - u), sign * 0.089 * u, 0.005 * Math.sin(v * Math.PI)],
      sign > 0 ? "#aa5149" : "#456970",
      "metal",
    );
  s.oval([0, 0, 0.009], [0.015, 0.015, 0.008], gold, "metal");
}

export const ribbonPivot: Point = [0.13, 0.752, -0.44];
function comet(s: TailorSculpt) {
  for (const side of [-1, 1])
    s.tube(
      [
        [0.13, 0.755, -0.44],
        [0.13 + side * 0.095, 0.843, -0.478],
        [0.13 + side * 0.164, 0.845, -0.488],
        [0.13 + side * 0.132, 0.757, -0.49],
        [0.13 + side * 0.042, 0.738, -0.477],
      ],
      0.025,
      side < 0 ? "#7888ae" : "#a18cae",
      "pearl",
    );
  s.oval([0.13, 0.752, -0.472], [0.058, 0.062, 0.036], "#e3bd82", "metal");
  star(s, [0.13, 0.753, -0.504], 0.044, "#f4d7a1", "pearl");
}

export function cometTails(s: TailorSculpt) {
  const paths: Point[][] = [
    [
      [0, 0, 0],
      [0.12, -0.09, -0.065],
      [0.28, -0.27, -0.18],
      [0.41, -0.44, -0.26],
      [0.53, -0.51, -0.34],
      [0.65, -0.45, -0.36],
    ],
    [
      [0, 0, 0],
      [-0.05, -0.095, -0.072],
      [-0.12, -0.27, -0.18],
      [-0.2, -0.43, -0.239],
      [-0.265, -0.51, -0.242],
      [-0.38, -0.467, -0.212],
    ],
  ];
  paths.forEach((points, i) => {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    const surface = (u: number, v: number): Point => {
      const p = curve.getPoint(u),
        normal = curve.getTangent(u);
      const w = (0.078 + 0.029 * Math.sin(u * Math.PI)) * (1 - 0.75 * u * u) * (v - 0.5);
      return [p.x - normal.y * w, p.y + normal.x * w, p.z + w * 0.35 * Math.sin(6 * u)];
    };
    s.surface(
      36,
      5,
      surface,
      (u, v) => (v < 0.13 || v > 0.87 ? gold : i ? "#7399a4" : u < 0.43 ? "#b290bd" : "#817fae"),
      "pearl",
    );
    for (const u of [0.28, 0.66, 0.9]) {
      const p = surface(u, 0.5);
      star(s, [p[0], p[1], p[2] - 0.009], i ? 0.014 : 0.021, "#f2dbaa", "metal");
    }
  });
  for (const [x, y, z, r] of [
    [0.67, -0.436, -0.36, 0.028],
    [0.73, -0.398, -0.38, 0.018],
    [-0.41, -0.452, -0.205, 0.017],
  ])
    star(s, [x, y, z], r, "#ffdf9d", "glow");
}

export const trinketDesigns = {
  "pearl-collar": pearlCollar,
  "courier-satchel": satchel,
  "tide-lantern": lantern,
  "moth-wings": mothWings,
  "compass-pin": compass,
  "comet-ribbon": comet,
};
