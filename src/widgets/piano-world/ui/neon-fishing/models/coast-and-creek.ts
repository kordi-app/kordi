import { Color } from "three";
import {
  eyes,
  finRays,
  flankLine,
  forkTail,
  midFin,
  pairFin,
  scaleHighlights,
  sides,
  speckle,
  type XY,
} from "./anatomy";
import { sampleBodyRing, type FishSculpt, type Ring } from "./sculpt";

// x runs from the caudal peduncle to the lip. Body sections carry their own
// centreline so markings, eyes and fins follow each species' silhouette.
function cheek(s: FishSculpt, r: Ring[], x: number, eye: number, iris: string, ink: string) {
  const [, y, h] = sampleBodyRing(r, x);
  eyes(s, r, x, y + h * 0.25, eye, iris);
  const [tip, lip] = r[r.length - 1];
  flankLine(
    s,
    r,
    [
      [tip - 0.003, lip],
      [tip - 0.045, lip - 0.012],
      [x + 0.01, y - h * 0.29],
    ],
    ink,
    0.007,
  );
  const g = x - 0.12;
  const [, cy, gy] = sampleBodyRing(r, g);
  flankLine(
    s,
    r,
    [
      [g + 0.04, cy + gy * 0.56],
      [g, cy + gy * 0.21],
      [g - 0.018, cy - gy * 0.23],
      [g + 0.034, cy - gy * 0.65],
    ],
    ink,
    0.008,
  );
}

function fan(s: FishSculpt, root: XY, rays: XY[], end: XY, color: string, edge: string) {
  midFin(s, [root, ...rays, end], color, edge);
  finRays(s, root, rays, edge);
}

function paired(s: FishSculpt, r: Ring[], x: number, color: string, edge: string) {
  const [, y, h, w] = sampleBodyRing(r, x);
  pairFin(
    s,
    [
      [x, y, w * 0.96],
      [x - 0.16, y - 0.045, w + 0.09],
      [x - 0.26, y - 0.105, w + 0.12],
      [x - 0.15, y - 0.14, w + 0.065],
      [x - 0.02, y - 0.068, w * 0.9],
    ],
    color,
    edge,
  );
  pairFin(
    s,
    [
      [-0.04, -h * 0.88, 0.04],
      [-0.13, -h - 0.085, 0.095],
      [-0.22, -h - 0.095, 0.12],
      [-0.15, -h * 0.81, 0.045],
    ],
    color,
    edge,
  );
}

export function crucian(s: FishSculpt) {
  const r: Ring[] = [
    [-0.61, 0, 0.061, 0.042],
    [-0.45, 0.01, 0.096, 0.06],
    [-0.22, 0.042, 0.226, 0.115],
    [0.06, 0.049, 0.283, 0.151],
    [0.29, 0.025, 0.235, 0.14],
    [0.47, -0.014, 0.142, 0.096],
    [0.6, -0.046, 0.049, 0.044],
    [0.63, -0.05, 0.023, 0.032],
  ];
  s.body(r, "#4a4534", "#fff1bd", "#bf8c45");
  scaleHighlights(s, r, -0.44, 0.32, 0.062, "#f0c878");
  forkTail(s, -0.58, 0.32, 0.235, "#956049", "#ebaa69", 0.65);
  fan(
    s,
    [-0.44, 0.102],
    [
      [-0.47, 0.23],
      [-0.35, 0.267],
      [-0.21, 0.354],
      [-0.07, 0.44],
      [0.07, 0.486],
    ],
    [0.16, 0.29],
    "#806044",
    "#dcad65",
  );
  paired(s, r, 0.28, "#c57241", "#f5c478");
  flankLine(
    s,
    r,
    [
      [-0.53, 0],
      [-0.23, -0.012],
      [0.04, -0.029],
      [0.29, -0.018],
    ],
    "#885532",
    0.005,
  );
  cheek(s, r, 0.455, 0.048, "#ffcf63", "#583325");
}

export function bitterling(s: FishSculpt) {
  const r: Ring[] = [
    [-0.55, 0, 0.047, 0.032],
    [-0.39, 0, 0.101, 0.06],
    [-0.15, 0.011, 0.202, 0.091],
    [0.12, 0.017, 0.224, 0.098],
    [0.34, 0.018, 0.155, 0.081],
    [0.49, 0.007, 0.07, 0.046],
    [0.54, 0.022, 0.017, 0.022],
  ];
  s.body(r, "#255c66", "#ffe6cb", "#9cdcd2", (x, y, z, u) => (u < -0.12 && x > 0.01 && x < 0.34 ? "#ed7998" : undefined));
  forkTail(s, -0.53, 0.26, 0.16, "#df637c", "#ffa187");
  fan(
    s,
    [-0.32, 0.12],
    [
      [-0.36, 0.257],
      [-0.23, 0.279],
      [-0.12, 0.31],
      [0.02, 0.338],
    ],
    [0.087, 0.213],
    "#e45272",
    "#ffbb84",
  );
  midFin(
    s,
    [
      [-0.35, -0.105],
      [-0.36, -0.24],
      [-0.24, -0.255],
      [-0.065, -0.173],
    ],
    "#c84666",
    "#f9a075",
  );
  flankLine(
    s,
    r,
    [
      [-0.54, 0],
      [-0.38, 0.009],
      [-0.19, 0.012],
      [0.07, 0.032],
    ],
    "#0b617d",
    0.028,
  );
  flankLine(
    s,
    r,
    [
      [-0.49, 0.022],
      [-0.24, 0.041],
      [0.13, 0.065],
    ],
    "#70fff3",
    0.009,
  );
  paired(s, r, 0.245, "#e7a089", "#fff2c8");
  cheek(s, r, 0.382, 0.051, "#ed594b", "#454156");
}

export function catfish(s: FishSculpt) {
  const r: Ring[] = [
    [-0.91, 0, 0.042, 0.023],
    [-0.61, 0.01, 0.068, 0.052],
    [-0.27, 0.02, 0.122, 0.084],
    [0.18, 0.009, 0.168, 0.147],
    [0.45, 0.005, 0.158, 0.19],
    [0.68, -0.009, 0.109, 0.174],
    [0.79, -0.022, 0.053, 0.117],
    [0.815, -0.017, 0.018, 0.062],
  ];
  s.body(r, "#283b39", "#d9c59e", "#6f7761", (x, y, z, u) =>
    u > -0.55 && Math.sin(x * 54 + u * 4) * Math.sin(x * 19 - u * 16) > 0.51 ? "#424d3e" : undefined,
  );
  midFin(
    s,
    [
      [-0.88, 0.028],
      [-1.04, 0.105],
      [-1.13, 0.053],
      [-1.14, -0.065],
      [-1.03, -0.118],
      [-0.5, -0.166],
      [0.054, -0.221],
      [0.1, -0.134],
      [-0.51, -0.046],
    ],
    "#5f6551",
    "#b6a579",
  );
  midFin(
    s,
    [
      [0.04, 0.15],
      [-0.012, 0.262],
      [0.091, 0.231],
      [0.15, 0.157],
    ],
    "#4c594d",
    "#918961",
  );
  paired(s, r, 0.37, "#6d6650", "#d5bc88");
  eyes(s, r, 0.605, 0.046, 0.029, "#cfbb7a");
  for (const d of sides) {
    s.tube(
      [
        [0.752, -0.018, d * 0.12],
        [0.858, 0.002, d * 0.218],
        [0.827, 0.052, d * 0.34],
        [0.6, 0.075, d * 0.456],
        [0.34, 0.04, d * 0.505],
        [0.17, -0.043, d * 0.52],
      ],
      [0.014, 0.012, 0.01, 0.008, 0.005, 0.001],
      "#43372f",
    );
    s.tube(
      [
        [0.755, -0.065, d * 0.08],
        [0.83, -0.122, d * 0.16],
        [0.8, -0.188, d * 0.22],
        [0.707, -0.222, d * 0.26],
      ],
      [0.009, 0.007, 0.004, 0.001],
      "#d2bd94",
    );
  }
  flankLine(
    s,
    r,
    [
      [0.81, -0.018],
      [0.752, -0.028],
      [0.64, -0.045],
      [0.57, -0.042],
    ],
    "#302428",
    0.009,
  );
}

export function mandarinFish(s: FishSculpt) {
  const r: Ring[] = [
    [-0.66, 0, 0.056, 0.043],
    [-0.47, 0.02, 0.095, 0.061],
    [-0.18, 0.047, 0.195, 0.119],
    [0.15, 0.046, 0.238, 0.147],
    [0.371, 0.032, 0.205, 0.133],
    [0.54, -0.018, 0.124, 0.105],
    [0.69, 0.007, 0.069, 0.072],
    [0.73, 0.021, 0.019, 0.054],
  ];
  s.body(r, "#51402b", "#f6dda0", "#d3a34e");
  for (const d of sides)
    for (let i = 0; i < 27; i++) {
      const x = -0.5 + (i % 9) * 0.11 + 0.024 * Math.sin(i * 7),
        [, y, h] = sampleBodyRing(r, x);
      const cy = y + h * ((Math.floor(i / 9) - 1) * 0.51 + 0.12 * Math.sin(i * 12));
      speckle(s, r, x, cy, 0.031 + (i % 4) * 0.007, h * 0.204, "#493125", d, i * 0.7);
      if (i % 3) speckle(s, r, x, cy, 0.016, h * 0.077, "#9e7134", d, i * 0.7);
    }
  midFin(
    s,
    [
      [-0.63, 0.048],
      [-0.87, 0.132],
      [-0.95, 0.081],
      [-0.96, -0.077],
      [-0.856, -0.127],
      [-0.61, -0.05],
    ],
    "#9a703d",
    "#f3bc56",
  );
  for (let i = 0; i < 10; i++) {
    const x = -0.35 + i * 0.067,
      [, y, h] = sampleBodyRing(r, x);
    midFin(
      s,
      [
        [x - 0.07, y + h - 0.044],
        [x - 0.067, y + h + 0.09 + 0.065 * Math.sin(i * 0.35)],
        [x - 0.034, y + h + 0.062],
        [x + 0.024, y + h - 0.033],
      ],
      "#866235",
      "#edc76a",
    );
  }
  paired(s, r, 0.29, "#c88b39", "#efd189");
  cheek(s, r, 0.509, 0.052, "#ffd465", "#432b1d");
  flankLine(
    s,
    r,
    [
      [0.482, 0.067],
      [0.351, 0.112],
      [0.174, 0.165],
    ],
    "#372b1e",
    0.021,
  );
}

// Fluted, tapered membranes. Each ray has a curved path and a rounded tip.
function northernFan(s: FishSculpt, x: number, base: number, span: number, height: number,
  sweep: number, peak: number, color: string, edge: string) {
  const cap: XY[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const arch = Math.sin(Math.PI*t) ** .63 * (1 + peak * (t - .5));
    cap.push([x + span*t - sweep*arch, base + height*arch*(i%2 ? 1 : .98)]);
  }
  midFin(s, [[x,base-.028*Math.sign(height)], ...cap, [x+span,base-.028*Math.sign(height)]], color,edge);
  for (let i=1; i<18; i+=2) {
    const [tx,ty] = cap[i];
    const rx = x + span * (.13 + .75*i/18);
    for (const d of sides) s.tube([
      [rx, base-.008*Math.sign(height), d*.009],
      [rx*.55+tx*.45-.009, base*.52+ty*.48, d*.012],
      [rx*.11+tx*.89, base*.11+ty*.89, d*.006],
    ], [.0038,.0026,.0011],edge,5);
  }
}

export function arcticChar(s: FishSculpt) {
  const r: Ring[] = [
    [-0.8, 0, 0.044, 0.036],
    [-0.57, 0.019, 0.087, 0.058],
    [-0.23, 0.035, 0.169, 0.127],
    [0.15, 0.019, 0.202, 0.15],
    [0.45, 0, 0.161, 0.12],
    [0.658, -0.019, 0.091, 0.068],
    [0.78, -0.035, 0.029, 0.036],
  ];
  s.body(r, "#163f49", "#ffdeb1", "#43716b", (x, y, z, u) => (u < -0.15 && x < 0.43 ? "#f56835" : undefined));
  forkTail(s, -0.76, 0.31, 0.2, "#3b6061", "#90aaa1", 0.74);
  northernFan(s,-.345,.177,.405,.169,.076,.7,"#305a60","#93bab0");
  northernFan(s,-.54,-.063,.19,-.094,.048,.5,"#c15230","#ffdfb3");
  midFin(
    s,
    [
      [-0.64, 0.08],
      [-0.63, 0.155],
      [-0.546, 0.13],
      [-0.49, 0.106],
    ],
    "#45636a",
  );
  for (const d of sides)
    for (let i = 0; i < 35; i++) {
      const x = -0.566 + (i % 12) * 0.081 + 0.027 * Math.sin(i),
        [, y, h] = sampleBodyRing(r, x);
      speckle(
        s,
        r,
        x,
        y + h * (Math.floor(i / 12) * 0.32 - 0.19 + 0.09 * Math.sin(i * 3)),
        0.011 + .004*Math.sin(i*7),
        0.009 + .003*Math.sin(i*7),
        i % 2 ? "#ffbf78" : "#ffdaac",
        d,
      );
    }
  paired(s, r, 0.357, "#e25531", "#fff8df");
  cheek(s, r, 0.616, 0.037, "#d1b267", "#3b3430");
}

export function pollock(s: FishSculpt) {
  const r: Ring[] = [
    [-.84,0,.053,.041],[-.64,.003,.079,.064],[-.39,.01,.123,.102],
    [-.17,.017,.152,.129],[.177,.015,.182,.153],[.38,.012,.177,.149],
    [.49,.006,.15,.128],[.62,-.004,.119,.105],[.743,-.013,.065,.065],[.788,-.008,.027,.035],
  ];
  const silver = new Color("#799797"), back = new Color("#233c40"), mark = new Color("#243c37");
  s.body(r, "#233c40", "#fff2d6", "#799797", (x, y, z, u) => {
    if (x > .48 || u <= .12) return;
    const cloud = Math.cos(24*x+u*5)+Math.sin(33*x-u*4)+.36*Math.sin(42*x+12*u);
    const amount = Math.min(1,(u-.12)*4,(.48-x)*9) * Math.max(0,cloud) * .37;
    return silver.clone().lerp(back,u**1.4).lerp(mark,amount);
  });
  forkTail(s,-.79,.28,.163,"#36575d","#97aba1",.83);
  northernFan(s,-.663,.077,.305,.119,.032,.21,"#38595a","#98b6a7");
  northernFan(s,-.344,.141,.316,.124,.048,.47,"#345155","#a4bfa9");
  northernFan(s,-.013,.173,.289,.149,.064,.86,"#324f53","#a8bfad");
  northernFan(s,-.625,-.068,.279,-.093,.029,.1,"#758f83","#d8dac1");
  northernFan(s,-.331,-.114,.36,-.099,.055,.37,"#779483","#e1debf");
  paired(s, r, 0.326, "#747b68", "#cbd1ad");
  flankLine(
    s,
    r,
    [
      [-0.78, 0],
      [-0.47, 0.017],
      [-0.1, 0.026],
      [0.178, 0.059],
      [0.36, 0.053],
    ],
    "#d5d4b2",
    0.004,
  );
  cheek(s, r, 0.589, 0.053, "#d2c38b", "#3c4140");
  s.tube(
    [
      [0.722, -0.066, 0],
      [0.731, -0.104, 0],
      [0.699, -0.135, 0],
    ],
    [0.008, 0.005, 0.001],
    "#b9ad85",
  );
}

export function moorishIdol(s: FishSculpt) {
  const r: Ring[] = [
    [-0.49, 0, 0.055, 0.042],
    [-0.347, 0.012, 0.178, 0.066],
    [-0.157, 0.02, 0.333, 0.114],
    [0.04, 0.015, 0.38, 0.126],
    [0.22, 0.002, 0.305, 0.108],
    [0.35, -0.03, 0.176, 0.086],
    [0.43, -0.086, 0.06, 0.042],
    [0.55, -0.117, 0.031, 0.023],
  ];
  s.body(r, "#fff1cc", "#fff7da", "#fffef2", (x, y) => {
    const u = x - 0.19 * y;
    if (u < -0.35 || Math.abs(u + 0.15) < 0.093 || Math.abs(u - 0.254) < 0.069) return "#17202b";
    if (u < -0.24 || (u > 0.095 && u < 0.189) || u > 0.4) return "#ffd139";
  });
  forkTail(s, -0.45, 0.205, 0.139, "#192532", "#fff6cd", 0.79);
  midFin(
    s,
    [
      [-0.4, 0.089],
      [-0.315, 0.37],
      [-0.071, 0.541],
      [0.11, 0.35],
      [-0.16, 0.287],
    ],
    "#ffd22d",
    "#fff2a5",
  );
  s.tube(
    [
      [0.14, 0.31, 0],
      [0.072, 0.507, 0],
      [-0.055, 0.644, 0],
      [-0.296, 0.732, 0],
      [-0.55, 0.714, 0],
      [-0.826, 0.593, 0],
    ],
    [0.048, 0.043, 0.032, 0.02, 0.011, 0.002],
    "#fffaea",
  );
  midFin(
    s,
    [
      [-0.4, -0.084],
      [-0.395, -0.344],
      [-0.21, -0.392],
      [0.054, -0.33],
      [-0.132, -0.27],
    ],
    "#ffcb27",
    "#fff3b5",
  );
  paired(s, r, 0.126, "#efab27", "#fff6c1");
  eyes(s, r, 0.272, 0.095, 0.044, "#e9a334");
  flankLine(
    s,
    r,
    [
      [0.548, -0.119],
      [0.503, -0.123],
      [0.458, -0.121],
    ],
    "#2d2530",
    0.006,
  );
}

export function cardinalfish(s: FishSculpt) {
  const r: Ring[] = [
    [-0.49, 0.006, 0.047, 0.041],
    [-0.342, 0.006, 0.088, 0.058],
    [-0.118, 0.025, 0.195, 0.109],
    [0.095, 0.018, 0.228, 0.128],
    [0.259, 0, 0.172, 0.112],
    [0.388, -0.015, 0.094, 0.073],
    [0.472, 0.003, 0.033, 0.034],
  ];
  s.body(r, "#798b9e", "#f7e5da", "#becdd2", (x, y) =>
    Math.abs(x + 0.274 - y * 0.23) < 0.042 ||
    Math.abs(x + 0.014 - y * 0.09) < 0.057 ||
    Math.abs(x - 0.295 + y * 0.22) < 0.041
      ? "#172231"
      : undefined,
  );
  forkTail(s, -0.463, 0.348, 0.305, "#172535", "#f0eddc", 0.2);
  fan(
    s,
    [0.017, 0.201],
    [
      [-0.105, 0.462],
      [0.027, 0.351],
      [0.099, 0.307],
    ],
    [0.164, 0.191],
    "#1b2331",
    "#f5e5cb",
  );
  fan(
    s,
    [-0.302, 0.11],
    [
      [-0.449, 0.377],
      [-0.237, 0.259],
      [-0.102, 0.337],
    ],
    [-0.037, 0.198],
    "#26364a",
    "#eee3d2",
  );
  midFin(
    s,
    [
      [-0.31, -0.055],
      [-0.429, -0.326],
      [-0.17, -0.235],
      [0.016, -0.195],
    ],
    "#1b2539",
    "#eee3df",
  );
  paired(s, r, 0.159, "#292b3c", "#efece0");
  for (const d of sides)
    for (let i = 0; i < 18; i++) {
      const x = -0.353 + (i % 6) * 0.102;
      speckle(s, r, x, (Math.floor(i / 6) - 1) * 0.057, 0.013, 0.013, "#fffdf1", d);
    }
  eyes(s, r, 0.279, 0.06, 0.068, "#b78353");
}
