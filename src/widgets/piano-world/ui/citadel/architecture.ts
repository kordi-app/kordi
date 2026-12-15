import {
  naveWall,
  supports,
  parapets,
  bays,
  climbs,
  freight,
  flights,
  masonry,
  paving,
  turrets,
  type Block,
  type Style,
} from "../../engine/citadel";
import {
  Workshop,
  brass,
  copper,
  ivory,
  deep,
  green,
  iron,
  leaf,
  charcoal,
  oak,
  rand,
  limestone,
  madder,
  stone,
  tau,
  slate,
  timber,
  verdigris,
} from "./workshop";

const palette: Record<Style, string> = {
  court: "#8a8c88",
  canal: "#81908a",
  roof: slate,
  wood: oak,
  garden: "#858258",
  tower: "#737c7e",
  iron,
};

function lamp(b: Workshop, x: number, y: number, z: number) {
  b.box(x, y + 0.65, z, 0.15, 1.3, 0.15, iron);
  b.box(x, y + 1.5, z, 0.34, 0.59, 0.34, "#ffdd8b", 0, 0, "glow");
  for (const h of [1.2, 1.83]) b.box(x, y + h, z, 0.52, 0.1, 0.52, brass);
  b.post(x, y + 2, z, 0.41, 0.32, charcoal, "spire4");
}

function ivy(b: Workshop, x: number, y: number, z: number, seed: number) {
  const length = 5 + Math.floor(rand(seed + x) * 8);
  for (let i = 0; i < length; i++) {
    const t = i / length;
    const dx = (rand(seed + i) - 0.5) * (1.52 - t);
    b.stamp(
      "rock",
      [x + dx, y - 0.23 * i, z + rand(i) * 0.2],
      [0.78 - 0.49 * t, 0.54 - t * 0.15, 0.35],
      rand(seed + x + i) > 0.63 ? green : i % 3 ? leaf : "#b6782c",
    );
  }
}

function pavingSlab(b: Workshop, p: Block) {
  const { x, z, top: y, w, d, h, style } = p;
  if (style === "wood") {
    b.box(x, y - h / 2 - 0.05, z, w, h, d, timber);
    const count = Math.ceil(w / 0.61);
    for (let i = 0; i < count; i++)
      b.box(x - w / 2 + (w * (i + 0.5)) / count, y - 0.06, z, w / count - 0.018, 0.12, d, i % 3 ? oak : "#67503e");
  } else b.stone(x, y - h / 2, z, w, h, d, palette[style]);
  // Dressed edge, projecting return and lower course are visible from below.
  for (const s of [-1, 1]) {
    b.box(x, y - 0.4, z + (s * d) / 2, w, 0.23, 0.11, style === "wood" ? brass : limestone);
    b.box(x + (s * w) / 2, y - 0.4, z, 0.1, 0.23, d, style === "wood" ? brass : limestone);
  }
  const count = Math.ceil(w / 4.5);
  for (let i = 0; i < count; i++)
    b.box(x - w / 2 + ((i + 0.5) * w) / count, y - 0.64, z, 0.27, 0.28, d - 0.05, style === "wood" ? timber : stone);
}

function arch(b: Workshop, x: number, y: number, z: number, r: number, c: string, depth = 0.64, n = 13) {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * Math.PI) / n;
    b.box(
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      z,
      ((Math.PI * r) / n) * 0.98,
      r * 0.21 + 0.09,
      depth,
      i === (n - 1) / 2 ? ivory : c,
      0,
      a - Math.PI / 2,
    );
  }
}
function tower(b: Workshop, t: (typeof turrets)[number], index: number) {
  const { x, z, base, r, height, cap } = t;
  const y = base + height;
  const capShade = index % 3 === 2 ? charcoal : slate;
  b.post(x, base + height * 0.5, z, r, height, index % 2 ? "#778083" : "#7d8181", "drum");
  for (let j = 0; j < height - 1; j += 5.8) {
    b.post(x, base + j + 0.22, z, r + 0.17, 0.44, stone, "band");
    b.post(x, base + j + 0.48, z, r + 0.22, 0.1, limestone);
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) * tau) / 12;
      const xx = x + r * 0.967 * Math.sin(a),
        zz = z + r * 0.967 * Math.cos(a);
      if (j + 4 < height && k % 2 === 0) {
        b.box(xx, base + j + 2.7, zz, 0.89, 2, 0.18, deep, a);
        b.box(xx, base + j + 1.64, zz, 1.25, 0.22, 0.37, ivory, a);
        b.box(xx, base + j + 3.79, zz, 1.11, 0.19, 0.32, limestone, a);
        for (const side of [-1, 1])
          b.box(
            xx + side * 0.19 * Math.cos(a) + 0.1 * Math.sin(a),
            base + j + 2.72,
            zz - side * 0.19 * Math.sin(a) + 0.1 * Math.cos(a),
            0.21,
            1.55,
            0.06,
            k % 4 ? charcoal : "#df962e",
            a,
            0,
            k % 4 ? "box" : "glow",
          );
      }
    }
  }
  b.post(x, y - 0.61, z, r + 0.67, 0.85, limestone, "band");
  b.post(x, y - 0.17, z, r + 0.8, 0.29, ivory);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    b.box(x + r * Math.sin(a), y + 0.31, z + r * Math.cos(a), r * 0.25, 0.89, 0.6, stone, a);
    b.box(x + (r + 0.15) * Math.sin(a), y - 1.11, z + (r + 0.15) * Math.cos(a), 0.35, 0.87, 0.49, limestone, a);
  }
  for (let i = 0; i < 5; i++) {
    const q = 1 - i * 0.18;
    b.post(x, y + cap * (1 - q * 0.5), z, q * r * 1.04, cap * q, i % 2 ? capShade : slate, "spire");
    b.post(x, y + cap * (1 - q), z, q * r * 1.04, 0.12, i === 0 ? brass : charcoal);
  }
  b.post(x, y + cap + 0.47, z, 0.086, 1.98, brass);
  for (let i = 0; i < 6; i++)
    b.box(
      x + 0.14 + i * 0.27,
      y + cap + 1 + 0.12 * Math.sin(i),
      z,
      0.31,
      0.68 - i * 0.09,
      0.07,
      index % 2 ? verdigris : madder,
    );
}

function interiors(b: Workshop) {
  for (const wall of masonry) {
    const { x, z, top, w, d, h, style } = wall;
    if (style === "roof") continue; // included in the room roof below
    if (style === "wood") b.box(x, top - h / 2, z, w, h, d, palette[style]);
    else b.stone(x, top - h / 2, z, w, h, d, palette[style]);
  }
  bays.forEach(({ x, y, z, face: f, style }, i) => {
    const front = z + f * 2.92;
    const hue = [madder, slate, "#594331", green, charcoal][i % 5];
    b.box(x, y + 0.023, z, 3.15, 0.038, 4.65, hue);
    for (const s of [-1, 1]) {
      b.box(x + s * 1.38, y + 0.05, z, 0.083, 0.032, 4.5, brass);
      b.box(x + s * 1.56, y + 1.6, front, 0.25, 3.2, 0.3, limestone);
      for (const m of [0.2, 2.96]) b.box(x + s * 1.56, y + m, front, 0.46, 0.4, 0.47, ivory);
    }
    arch(b, x, y + 2.66, front, 1.56, limestone, 0.32, 9);
    b.stamp("roof", [x, y, z], [1, 1, 1], "#ffffff");
    for (const s of [-1, 1]) b.box(x, y + 4.15, z + s * 3, 6, 0.21, 0.17, oak);
    if (i % 2 === 0) ivy(b, x + 2.32, y + 4.61, front + 0.35 * f, i);
    const back = z - 2.57 * f;
    b.box(x, y + 2, back, 1.41, 2.75, 0.18, charcoal);
    for (const s of [-1, 1])
      b.box(x + s * 0.3, y + 2, back + 0.11 * f, 0.49, 2.41, 0.055, i % 3 ? "#73857c" : "#e69f48");
    b.box(x, y + 2, back + 0.15 * f, 1.4, 0.12, 0.1, timber);
    b.box(x - 1.54, y + 1.13, z - f * 1.54, 1.96, 0.16, 1.25, timber);
    if (style === "canal") {
      for (let j = 0; j < 6; j++) b.box(x - 2.6 + j * 0.26, y + 2.1, front, 0.08, 4.2, 0.08, iron);
    } else if (i % 3 === 0) {
      for (let j = 0; j < 4; j++)
        b.box(x - 2 + j * 0.25, y + 1.55, z - f * 1.54, 0.21, 0.7 + rand(j) * 0.25, 0.56, [slate, madder, oak, deep][j]);
    } else {
      b.post(x - 1.54, y + 1.51, z - f * 1.54, 0.4, 0.73, copper, "band");
      b.stamp("rock", [x - 1.54, y + 2.02, z - f * 1.54], [1.2, 1, 1.2], green);
    }
    // Salvaged chart drawers, bronze handles and braced wall panels.
    for (const h of [0.35, 0.8]) {
      b.box(x - 1.54, y + h, z - f * 0.965, 1.63, 0.36, 0.06, timber);
      b.box(x - 1.54, y + h, z - f * 0.91, 0.35, 0.09, 0.065, brass);
    }
    for (const s of [-1, 1]) {
      b.box(x + s * 2.55, y + 2.2, z - 2.46 * f, 0.24, 4.4, 0.26, oak);
      b.beam([x + s * 2.55, y + 2.95, z - f * 2.39], [x + s * 1.09, y + 4.42, z - f * 2.39], 0.16, timber);
    }
    b.box(x, y + 4.35, z - f * 2.39, 5.44, 0.28, 0.27, timber);
    if (i % 4 === 1 || style === "canal") {
      for (const h of [0.19, 0.76, 1.22]) b.post(x + 2.05, y + h, z - f * 0.64, 0.51, 0.12, iron);
      b.post(x + 2.05, y + 0.71, z - f * 0.64, 0.49, 1.24, oak, "band");
    }
    lamp(b, x + 2.28, y, front + 0.36 * f);
  });
}

function stairs(b: Workshop) {
  for (const { treads, dx, dz } of flights) {
    const start = treads[0],
      end = treads.at(-1)!;
    treads.forEach(({ x, z, top, w, d }, i) => {
      b.box(x, top - 0.25, z, w, 0.5, d, i % 4 ? limestone : "#8c8a74");
      b.box(x - dx * 0.22, top - 0.056, z, dx ? 0.08 : w, 0.1, dz ? 0.08 : d, ivory);
    });
    for (const side of [-1, 1]) {
      const a = (side * dz * start.w) / 2,
        c = (side * dx * start.d) / 2;
      b.beam([start.x + a, start.top + 0.88, start.z + c], [end.x + a, end.top + 0.88, end.z + c], 0.19, brass);
      b.beam([start.x + a, start.top - 0.24, start.z + c], [end.x + a, end.top - 0.24, end.z + c], 0.45, deep);
      treads.forEach(({ x, z, top }, i) => {
        if (i % 4 === 0 || i === treads.length - 1) b.box(x + a, top + 0.28, z + c, 0.18, 1.25, 0.18, timber);
      });
      lamp(b, start.x + a, start.top, start.z + c);
    }
  }
}
// West clock and the eastern nave frame the dry dock. The central spans stay clear.
function landmarks(b: Workshop) {
  // Portcullis pocket and staggered keystones. Recessed iron behind the rounded crown.
  for (let i = -6; i <= 6; i++) {
    const h = 3.1 - Math.sqrt(9 - i * i * 0.23);
    if (h > 0.025) b.box(i * 0.46, 18 - h * 0.5, 34, 0.48, h, 2.56, deep);
  }
  for (const z of [32.56, 35.44]) {
    b.box(0, 21.91, z, 16, 0.5, 0.54, limestone);
    b.box(0, 22.3, z, 16.35, 0.21, 0.88, ivory);
    b.box(0, 18.94, z, 15.6, 0.2, 0.35, stone);
    for (let i = -6; i <= 6; i++) b.box(i * 1.2, 21.4, z, 0.54, 0.66, 0.45, deep);
    for (let i = -4; i <= 4; i++) b.box(i * 1.68, 22.92, z, 1, 1, 0.59, limestone);
    b.box(0, 20.24, z, 2.25, 2.25, 0.39, brass, 0, 0.785);
    b.box(0, 20.24, z, 1.89, 1.89, 0.51, charcoal, 0, 0.785);
    b.box(0, 20.3, z, 0.18, 1.79, 0.64, ivory);
    b.box(0, 20.67, z, 1.07, 0.15, 0.64, ivory);
    for (const s of [-1, 1]) {
      b.box(s * 0.43, 19.67, z, 0.98, 0.19, 0.64, ivory, 0, s * 0.55);
      b.box(s * 3.69, 14.88, z, 0.98, 5.76, 0.88, limestone);
      for (let k = 0; k < 8; k++) b.box(s * 3.69, 12.38 + k * 0.71, z, 1.14, 0.59, 1, k % 2 ? ivory : limestone);
    }
  }
  arch(b, 0, 15, 35.37, 3.12, limestone);
  arch(b, 0, 15, 32.62, 3.12, limestone);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const x = side * (11 + 2.24 * j);
      b.box(x, 22.59, 34, 1.4, 1.24, 2.65, limestone);
      b.box(x, 23.27, 34, 1.58, 0.18, 2.86, ivory);
      b.box(x, 17.9, 35.37, 0.46, 2.14, 0.22, deep);
      if (j % 2 === 0) ivy(b, x, 22.16, 35.5, j);
    }
    for (const x of [12.8, 22]) {
      b.stone(x * side, 16.8, 35.65, 1.16, 9.6, 0.89, limestone);
      b.box((x + 2.5) * side, 18.22, 35.64, 1.92, 4.6, 0.1, madder);
      b.box((x + 2.5) * side, 17.6, 35.72, 0.98, 0.98, 0.1, ivory, 0, 0.785);
    }
    // Wind catches the ochre leaves in the lee of the gate towers.
    for (let i = 0; i < 64; i++) {
      const seed = i + side * 64;
      const x = 5.4 + rand(seed) * 10;
      const z = 38.2 + rand(seed + 4) * 4.4;
      if (side > 0 && x > 8.9) continue; // leave the canal stairwell clear
      const size = 0.13 + rand(seed + 17) * 0.18;
      b.box(side * x, 12.025, z, size, 0.035, size * 0.6, i % 3 ? leaf : copper, rand(i) * tau, 0.11);
    }
    for (let i = 0; i < 6; i++) lamp(b, side * (4 + i * 6), 12, 42);
    for (let i = 0; i < 4; i++) lamp(b, side * 5, 12, 29 - i * 7);
    // Buttresses beneath the high crossing.
    for (const z of [-26.4, -21.6]) {
      b.stone(side * 11, 22.2, z, 2.06, 44.4, 1.28, stone);
      for (let j = 0; j < 6; j++) b.box(side * 11, 5 + j * 7, z, 2.64, 0.42, 1.71, limestone);
    }
    if (side > 0)
      for (let i = 0; i < 4; i++) {
        const z = -28 + i * 5;
        b.stone(naveWall, 42, z, 1.18, 20, 1.18, limestone);
        for (const h of [32.5, 40, 48.5]) b.box(naveWall, h, z, 1.84, 1, 1.84, ivory);
        if (i < 3) {
          b.box(naveWall + 0.85, 42, z + 2.5, 0.35, 19, 5.15, deep);
          for (let j = 0; j < 5; j++)
            b.box(
              naveWall + 0.57,
              42,
              z + 0.93 + j * 0.78,
              0.12,
              12 - Math.abs(j - 2) * 2,
              0.63,
              [verdigris, "#9ca481", brass, slate, madder][j],
            );
        }
      }
    b.stone(side * 3.5, 13.4, 55.5, 1.3, 4.8, 2.7, stone);
    lamp(b, side * 2.45, 12, 54.5);
    b.box(side * 3, 14.5, 55, 0.82, 2, 0.25, verdigris);
  }
  arch(b, 0, 34, -21.6, 11, limestone, 1.21, 27);
  arch(b, 0, 34, -26.4, 11, limestone, 1.21, 27);
  for (const x of [-13, -5, 6, 14]) lamp(b, x, 45, -26);
  // Bell tower return arch.
  arch(b, 0, 15, 55.5, 3.52, limestone, 1.2);
  for (const z of [-29.5, -12.5]) {
    for (const x of [32, naveWall]) b.stone(x, 40, z, 0.93, 16, 1.06, limestone);
    arch(b, 40, 46, z, 8, ivory, 0.93, 21);
    for (const s of [-1, 1]) b.beam([40, 57, z], [40 + s * 9, 50, z], 0.46, timber);
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) {
      b.box(40 + s * (i + 0.5), 56.8 - i * 0.71, -21, 1.4, 0.35, 18.5, i % 2 ? slate : charcoal, 0, -s * 0.62);
    }
  // Clock hands, radial indices and raised rim.
  b.box(-55, 40, -3.95, 6, 6, 0.53, deep);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    b.box(-55 + Math.cos(a) * 3, 40 + Math.sin(a) * 3, -3.6, 0.34, 0.42, 0.55, brass, 0, a);
    if (i % 4 === 0) b.box(-55 + Math.cos(a) * 2.4, 40 + Math.sin(a) * 2.4, -3.53, 0.55, 0.12, 0.14, ivory, 0, a);
  }
  b.beam([-55, 40, -3.48], [-56.5, 41.8, -3.48], 0.15, ivory);
  b.beam([-55, 40, -3.48], [-53.62, 40.54, -3.48], 0.21, copper);
}

// Terraces have a finished underside. Corbels sit on the water-facing walls,
// with larger voussoirs and pennants framing the last climb.
function casemates(b: Workshop) {
  for (const [x, z, w, d, y] of parapets) {
    const length = Math.max(w, d);
    b.box(x, y + 0.78, z, w + 0.14, 0.15, d + 0.14, ivory);
    const n = Math.floor(length / 2.25);
    for (let i = 0; i < n; i++) {
      const offset = ((i + 0.5) * length) / n - length / 2;
      const ax = x + (w > d ? offset : 0),
        az = z + (d > w ? offset : 0);
      b.stone(ax, y + 1.18, az, w > d ? 1.27 : 0.62, 0.86, d > w ? 1.27 : 0.62, stone);
      b.box(ax, y + 1.64, az, w > d ? 1.37 : 0.72, 0.14, d > w ? 1.37 : 0.72, limestone);
    }
  }
  for (const [x, z, base, w, top, d] of supports) {
    for (let h = top - 1; h > base + 2; h -= 6.5) {
      b.box(x, h, z, w + 0.39, 0.33, d + 0.39, stone);
      b.box(x, h + 0.23, z, w + 0.48, 0.12, d + 0.48, limestone);
      for (const side of [-1, 1]) {
        const count = Math.floor(w / 4);
        for (let i = 0; i < count; i++) {
          const cx = x + ((i + 0.5) * w) / count - w / 2;
          b.box(cx, h - 2.65, z + d * 0.5 * side, 0.72, 2.35, 0.12, deep);
          b.box(cx, h - 3.92, z + d * 0.5 * side, 1.05, 0.24, 0.34, ivory);
        }
      }
    }
  }
  for (const x of [-24, -12, 0, 12, 24]) {
    b.stone(x, 25, -43.7, 2.61, 52, 2.91, stone);
    for (const y of [17, 34, 48.5]) b.box(x, y, -43.7, 3.5, 0.72, 3.7, ivory);
    if (x < 24) arch(b, x + 6, 43, -43.7, 6, limestone, 2, 17);
    b.box(x, 40, -42.14, 1.74, 8, 0.14, slate);
    b.box(x, 37, -42.03, 1.14, 1.14, 0.14, ivory, 0, 0.785);
  }
  // A compass rose on the summit and at the gate, visible from the high walks.
  for (const [x, y, z, r] of [
    [0, 12, 45, 3.88],
    [55, 60, -43, 6.43],
    [0, 12, 16, 5.8],
  ]) {
    b.post(x, y + 0.019, z, r, 0.033, deep);
    b.post(x, y + 0.04, z, r * 0.94, 0.023, brass);
    b.post(x, y + 0.056, z, r * 0.91, 0.018, charcoal);
    for (let j = 0; j < 16; j++) {
      const a = (j * tau) / 16,
        scale = j % 2 ? 0.56 : 0.84;
      b.box(
        x + Math.sin(a) * r * 0.82,
        y + 0.085,
        z + Math.cos(a) * r * 0.82,
        0.09,
        0.045,
        0.19,
        a % 2 ? brass : limestone,
        a,
      );
      if (j % 2 === 0)
        b.box(
          x + Math.sin(a) * r * 0.34,
          y + 0.078,
          z + Math.cos(a) * r * 0.34,
          0.16,
          0.029,
          r * scale,
          j % 4 ? verdigris : ivory,
          a,
        );
    }
    b.box(x, y + 0.105, z, r * 0.43, 0.037, r * 0.43, copper, 0.785);
    b.box(x, y + 0.131, z, r * 0.29, 0.037, r * 0.29, slate, 0.785);
  }
}

export function architecture(b: Workshop) {
  casemates(b);
  for (const p of paving) pavingSlab(b, p);
  for (const { bottom: { x, y, z }, top } of climbs) {
    const h = top - y;
    for (const s of [-1, 1]) b.box(x + s * 0.62, y + h / 2, z - 0.76, 0.13, h + 2, 0.18, brass);
    for (let i = 0; i < h * 2; i++) b.box(x, y + i * 0.5, z - 0.76, 1.24, 0.14, 0.15, oak);
  }
  for (const side of [-1, 1]) {
    b.post(freight.x + side * 1.8, (freight.low + freight.high) / 2, freight.z, 0.071, freight.high - freight.low, iron);
  }
  interiors(b);
  stairs(b);
  turrets.forEach((t, i) => tower(b, t, i));
  landmarks(b);
}
