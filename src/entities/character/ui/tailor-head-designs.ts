import { TailorSculpt, TAU, brass, cream, gold, navy, paleGold, radial, strap, type Point } from "./tailor-sculpt";

function shellBonnet(s: TailorSculpt) {
  s.surface(
    48,
    14,
    (u, v) => {
      const angle = u * TAU,
        arc = (v * Math.PI) / 2,
        r = 0.427 * Math.cos(arc);
      return [
        r * Math.sin(angle),
        1.245 + 0.23 * Math.sin(arc) - 0.028 * (1 - v) * Math.cos(angle),
        -0.015 + 0.91 * r * Math.cos(angle),
      ];
    },
    "#d9b8a5",
    "pearl",
  );
  const shell = (u: number, v: number): Point => {
    const angle = (u - 0.5) * 2.61,
      scallop = 0.94 + 0.06 * Math.cos((u - 0.5) * TAU * 9);
    const r = v * scallop,
      flute = 0.023 * Math.cos((u - 0.5) * TAU * 9) * v;
    return [
      0.5 * r * Math.sin(angle),
      1.29 + 0.46 * r * Math.cos(angle),
      0.257 + 0.115 * Math.sin(v * Math.PI) - 0.12 * v + flute,
    ];
  };
  s.surface(
    108,
    18,
    shell,
    (u, v) => (v < 0.18 ? "#d3aa98" : Math.cos((u - 0.5) * TAU * 9) > 0.55 ? "#f1dcc4" : "#e7c2b3"),
    "pearl",
  );
  s.tube(
    Array.from({ length: 73 }, (_, i) => shell(i / 72, 1)),
    0.008,
    paleGold,
  );
  for (let i = 0; i <= 8; i++)
    s.tube(
      [shell((i + 0.5) / 9, 0.12), shell((i + 0.5) / 9, 0.49), shell((i + 0.5) / 9, 0.82)],
      0.0055,
      "#d5ae98",
      "pearl",
    );
  for (const side of [-1, 1]) {
    s.oval([side * 0.335, 1.32, 0.188], [0.068, 0.083, 0.047], "#e4b9ab", "pearl");
    for (let i = 0; i < 3; i++)
      s.oval([side * (0.349 + i * 0.01), 1.322 - i * 0.043, 0.215], [0.021, 0.023, 0.021], cream, "pearl");
  }
  s.oval([0, 1.315, 0.31], [0.064, 0.059, 0.051], "#ffedd0", "pearl");
}

function buoyCap(s: TailorSculpt) {
  const red = "#bd5140",
    orange = "#de6e47";
  s.surface(
    68,
    28,
    (u, v) => {
      const a = u * TAU,
        arc = v * 1.55,
        r = (0.439 + 0.007 * Math.cos(a * 30)) * Math.cos(arc);
      return [
        r * Math.sin(a) - 0.035 * v * v,
        1.215 + 0.32 * Math.sin(arc),
        r * 0.92 * Math.cos(a) - 0.045 * v * v,
      ];
    },
    (u, v) =>
      v > 0.32 && v < 0.48 ? cream : v > 0.62 && v < 0.7 ? "#e9cdb3" : Math.cos(u * TAU * 30) > 0.6 ? red : orange,
  );
  strap(s, (a) => radial(a, 0.451, 1.222, 0.92), 0.087, navy, "#8aaca7");
  s.oval([-0.036, 1.553, -0.04], [0.079, 0.07, 0.078], red);
  s.tube(
    [
      [-0.045, 1.535, -0.04],
      [-0.096, 1.59, -0.043],
      [-0.04, 1.63, -0.04],
      [0.016, 1.593, -0.04],
      [-0.025, 1.55, -0.04],
    ],
    0.02,
    cream,
    "cloth",
  );
  s.oval([0, 1.235, 0.416], [0.078, 0.079, 0.02], "#c49c66", "metal");
  s.oval([0, 1.235, 0.435], [0.063, 0.064, 0.009], navy, "cloth");
  s.ring([0, 1.264, 0.447], 0.012, 0.0045, cream);
  s.tube(
    [
      [0, 1.251, 0.447],
      [0, 1.207, 0.448],
    ],
    0.005,
    cream,
  );
  s.tube(
    [
      [-0.034, 1.233, 0.447],
      [-0.032, 1.213, 0.447],
      [0, 1.205, 0.45],
      [0.032, 1.213, 0.447],
      [0.034, 1.233, 0.447],
    ],
    0.006,
    cream,
  );
}

function koiComb(s: TailorSculpt) {
  // Set the comb's teeth into the right temple, with a curved carved fish as its spine.
  const red = "#ce5546",
    ivory = "#eed5a9";
  s.tube(
    [
      [-0.015, 1.405, 0.209],
      [0.18, 1.449, 0.19],
      [0.382, 1.393, 0.127],
      [0.47, 1.32, 0.07],
    ],
    0.03,
    brass,
  );
  for (let i = 0; i < 6; i++) {
    const x = 0.02 + i * 0.071,
      y = 1.41 + 0.035 * Math.sin(i * 0.72),
      z = 0.212 - i * 0.015;
    s.tube(
      [
        [x, y, z],
        [x + 0.025, y - 0.067, z + 0.018],
        [x + 0.036, y - 0.129, z + 0.017],
      ],
      0.01,
      paleGold,
    );
  }
  const body = (u: number, v: number): Point => {
    const theta = v * TAU,
      curve = Math.sin(Math.PI * u) ** 0.62;
    return [
      -0.085 + 0.44 * u,
      1.48 + 0.038 * Math.sin(u * Math.PI) + curve * 0.088 * Math.sin(theta),
      0.174 + curve * 0.077 * Math.cos(theta),
    ];
  };
  s.surface(
    48,
    26,
    body,
    (u, v) => {
      const p = Math.cos(21 * u + 1.4 * Math.sin(v * TAU)),
        q = Math.sin(13 * u + v * TAU);
      return p > 0.25 ? red : q < -0.87 ? "#4b4942" : ivory;
    },
    "pearl",
  );
  for (const side of [-1, 1]) {
    s.surface(
      16,
      10,
      (u, v) => {
        const along = (1 - Math.cos(Math.PI * v)) / 2,
          spread = (u - 0.5) * Math.sin(Math.PI * v);
        return [
          -0.078 - 0.123 * along + 0.021 * spread,
          1.48 + side * (0.056 * along + 0.069 * spread),
          0.173 + 0.013 * Math.sin(v * Math.PI),
        ];
      },
      (u, v) => (u > 0.64 && v > 0.45 ? ivory : red),
      "pearl",
    );
    s.oval([0.291, 1.512, 0.174 + 0.065 * side], [0.014, 0.016, 0.008], "#343738", "glass");
    s.tube(
      [
        [0.33, 1.485, 0.174 + side * 0.038],
        [0.39, 1.5, 0.174 + side * 0.06],
        [0.405, 1.515, 0.174 + side * 0.055],
      ],
      0.005,
      paleGold,
    );
  }
  s.surface(
    16,
    9,
    (u, v) => [0.07 + 0.16 * u, 1.546 + v * 0.06 * Math.sin(Math.PI * u), 0.165 - 0.025 * v],
    ivory,
    "pearl",
  );
  s.ring([0.448, 1.345, 0.106], 0.041, 0.009, gold);
  s.tube(
    [
      [0.47, 1.331, 0.109],
      [0.492, 1.26, 0.115],
      [0.5, 1.205, 0.123],
    ],
    0.007,
    red,
    "cloth",
  );
  s.oval([0.5, 1.196, 0.122], [0.028, 0.033, 0.027], gold);
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7;
    s.tube(
      [
        [0.5, 1.179, 0.123],
        [0.511 + 0.016 * Math.cos(a), 1.119, 0.13 + 0.016 * Math.sin(a)],
        [0.526 + 0.023 * Math.cos(a), 1.047 + 0.009 * Math.sin(a), 0.132 + 0.023 * Math.sin(a)],
      ],
      0.008,
      i % 2 ? red : "#b24241",
      "cloth",
    );
  }
}

function brassVisor(s: TailorSculpt) {
  strap(s, (a) => radial(a, 0.453, 1.195 - (0.045 * (1 - Math.cos(a))) / 2, 0.91), 0.072, "#745041", "#bb9067");
  for (const side of [-1, 1]) {
    const p: Point = [side * 0.173, 1.225, 0.345],
      rot: Point = [-0.35, side * 0.32, side * 0.065];
    s.oval(p, [0.163, 0.142, 0.068], "#63443a", "cloth", rot);
    s.ring([p[0] + side * 0.007, p[1] + 0.018, p[2] + 0.022], 0.127, 0.023, gold, "metal", rot, [1.12, 0.94, 1]);
    s.oval([p[0] + side * 0.013, p[1] + 0.019, p[2] + 0.032], [0.138, 0.117, 0.048], "#42868a", "glass", rot);
    s.ring(
      [p[0] + side * 0.017, p[1] + 0.031, p[2] + 0.051],
      0.119,
      0.008,
      paleGold,
      "metal",
      rot,
      [1.075, 0.91, 1],
    );
    s.tube(
      [
        [p[0] - 0.072, p[1] + 0.079, p[2] + 0.048],
        [p[0] - 0.045, p[1] + 0.095, p[2] + 0.057],
        [p[0] - 0.016, p[1] + 0.098, p[2] + 0.073],
      ],
      0.007,
      "#bdd9ce",
      "glass",
    );
    s.oval([side * 0.366, 1.19, 0.25], [0.035, 0.043, 0.033], brass, "metal");
  }
  s.tube(
    [
      [-0.041, 1.229, 0.393],
      [0, 1.253, 0.407],
      [0.041, 1.229, 0.393],
    ],
    0.016,
    gold,
  );
}

function orchid(s: TailorSculpt) {
  // Pleated silk fan behind a spray of orchid petals.
  const base: Point = [-0.282, 1.321, 0.125];
  const fan = (u: number, v: number): Point => {
    const a = (u - 0.5) * 1.98 - 0.53;
    return [
      base[0] + Math.sin(a) * 0.38 * v,
      base[1] + Math.cos(a) * 0.4 * v,
      base[2] - 0.07 * v + 0.023 * v * Math.cos(u * TAU * 7),
    ];
  };
  s.surface(70, 12, fan, (u) => (Math.cos(u * TAU * 7) > 0.25 ? "#dcc4b1" : "#ba9392"), "pearl");
  s.tube(
    Array.from({ length: 57 }, (_, i) => fan(i / 56, 1)),
    0.009,
    gold,
  );
  for (let i = 0; i <= 7; i++) s.tube([fan(i / 7, 0.1), fan(i / 7, 0.55), fan(i / 7, 1)], 0.005, gold);
  const flower = (center: Point, size: number) => {
    const petals = [
      { a: 1.59, l: 0.162, w: 0.052, h: 0.002, c: "#c982a9" },
      { a: -0.66, l: 0.145, w: 0.055, h: 0.008, c: "#bd77a1" },
      { a: 3.87, l: 0.149, w: 0.054, h: 0.013, c: "#c379a6" },
      { a: 0.47, l: 0.174, w: 0.078, h: 0.032, c: "#d98ab7" },
      { a: 2.69, l: 0.167, w: 0.085, h: 0.046, c: "#df99bc" },
    ];
    for (const { a, l, w, h, c } of petals) {
      s.surface(
        16,
        20,
        (u, v) => {
          const along = (1 - Math.cos(Math.PI * v)) / 2;
          const spread = (u * 2 - 1) * w * Math.sin(Math.PI * v);
          return [
            center[0] + size * (l * along * Math.cos(a) - spread * Math.sin(a)),
            center[1] + size * (l * along * Math.sin(a) + spread * Math.cos(a)),
            center[2] +
              size * (h + 0.029 * Math.sin(v * Math.PI) - 0.018 * (u * 2 - 1) ** 2 * Math.sin(v * Math.PI)),
          ];
        },
        (_u, v) => (v < 0.26 ? "#b66b98" : c),
        "pearl",
      );
    }
    s.surface(
      18,
      14,
      (u, v) => {
        const a = (u - 0.5) * 2.9,
          r = (0.025 + 0.025 * Math.sin(v * Math.PI)) * size;
        return [
          center[0] + r * Math.sin(a),
          center[1] - 0.012 * size - 0.08 * v * size + 0.015 * Math.cos(a) * size,
          center[2] + (0.055 + 0.032 * v + 0.012 * Math.cos(a)) * size,
        ];
      },
      "#a34279",
      "pearl",
    );
    s.oval(
      [center[0], center[1] + 0.004 * size, center[2] + 0.078 * size],
      [0.024 * size, 0.019 * size, 0.014 * size],
      "#eabc72",
      "pearl",
    );
  };
  flower([-0.263, 1.365, 0.258], 1);
  flower([-0.409, 1.31, 0.203], 0.64);
  s.tube(
    [
      [-0.37, 1.31, 0.165],
      [-0.432, 1.225, 0.16],
      [-0.415, 1.15, 0.156],
    ],
    0.01,
    "#799288",
    "cloth",
  );
}

function orrery(s: TailorSculpt) {
  strap(s, (a) => radial(a, 0.361, 1.3, 0.9), 0.045, navy, gold);
  for (const side of [-1, 1])
    s.tube(
      [
        [side * 0.3, 1.31, 0.14],
        [side * 0.27, 1.405, 0.16],
        [side * 0.18, 1.467, 0.059],
        [0, 1.479, 0.012],
      ],
      0.014,
      brass,
    );
  s.lathe(
    [0, 1.455, 0],
    [
      [0.062, 0],
      [0.063, 0.018],
      [0.026, 0.039],
      [0.023, 0.108],
      [0.049, 0.125],
    ],
    gold,
  );
  s.oval([0, 1.619, 0], [0.083, 0.083, 0.083], "#df9d45", "metal");
  s.ring([0, 1.619, 0], 0.088, 0.009, paleGold, "metal", [1.17, 0.22, 0]);
}

export function orreryPlanets(s: TailorSculpt) {
  const p: Point = [0, 0, 0],
    a = 0.67;
  s.ring(p, 0.342, 0.009, gold, "metal", [1.12, 0.04, 0.22], [1, 0.7, 1]);
  s.ring(p, 0.24, 0.006, "#b79974", "metal", [0.58, -0.12, -0.49], [1, 0.88, 1]);
  s.oval([0.314, 0.049, -0.101], [0.048, 0.048, 0.048], "#81aaa9", "pearl");
  s.ring([0.314, 0.049, -0.101], 0.063, 0.006, paleGold, "metal", [1.15, 0.1, -0.35]);
  s.oval([-0.185, 0.097, 0.049], [0.029, 0.029, 0.029], "#c27669", "pearl");
  s.oval([-0.317, -0.047, 0.095], [0.017, 0.017, 0.017], paleGold, "glow");
  s.tube(
    [
      [0, 0, 0],
      [0.11 * Math.cos(a), 0.014, -0.05],
      [0.22, 0.037, -0.082],
      [0.314, 0.049, -0.101],
    ],
    0.005,
    brass,
  );
}

export const headDesigns = {
  "shell-bonnet": shellBonnet,
  "buoy-cap": buoyCap,
  "koi-comb": koiComb,
  "brass-visor": brassVisor,
  "orchid-fascinator": orchid,
  "orrery-halo": orrery,
};
