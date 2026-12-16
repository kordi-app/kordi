import {
  chambers,
  portals,
  supports,
  parapets,
  pathLamps,
  bays,
  galleryRise,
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
    b.spray(x + dx, y - .23 * i, z + .13, .71 - .37 * t,
      rand(seed + x + i) > .63 ? green : i % 3 ? leaf : "#b6782c", Math.PI / 2, 1.22);
  }
}

function pavingSlab(b: Workshop, p: Block) {
  const { x, z, top: y, w, d, h, style } = p;
  // The grating carries feet but admits light and sightlines from the lamps below.
  if (style === "iron") {
    const bars = Math.ceil(w / 0.5);
    for (let i = 0; i < bars; i++) {
      b.box(x - w / 2 + (w * (i + 0.5)) / bars, y - 0.08, z, 0.11, 0.16, d, iron);
    }
    for (const side of [-1, 1]) {
      b.box(x, y - 0.14, z + (side * (d - 0.18)) / 2, w, 0.28, 0.18, brass);
      b.box(x + (side * (w - 0.14)) / 2, y - 0.2, z, 0.14, 0.4, d, timber);
    }
    return;
  }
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

function arch(b: Workshop, x: number, y: number, z: number, r: number, color: string, depth: number, acrossZ = false) {
  b.box(x, y, z, r, r, depth, color, acrossZ ? -Math.PI / 2 : 0, 0, "arch");
}
function tower(b: Workshop, t: (typeof turrets)[number], index: number) {
  const { x, z, base, r, height, cap } = t;
  const y = base + height;
  const capShade = index % 3 === 2 ? charcoal : slate;
  b.post(x, base + height * 0.5, z, r, height, index % 2 ? "#778083" : "#7d8181", "drum");
  for (let j = 0; j < height - 1; j += 5.8) {
    b.post(x, base + j + 0.22, z, r + 0.17, 0.44, stone, "stringcourse");
    b.post(x, base + j + 0.48, z, r + 0.22, 0.1, limestone);
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) * tau) / 12;
      const xx = x + r * 0.997 * Math.sin(a),
        zz = z + r * 0.997 * Math.cos(a);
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
  b.post(x, y + cap + 1.5, z, .13, .14, brass);
  b.stamp("pennant", [x + .07, y + cap + 1, z], [2.24, .83, 1], index % 2 ? "#56a69d" : "#bf4930");
}

function interiors(b: Workshop) {
  for (const wall of masonry) {
    const { x, z, top, w, d, h, style } = wall;
    if (style === "roof") continue; // included in the room roof below
    if (style === "wood") b.box(x, top - h / 2, z, w, h, d, palette[style]);
    else b.stone(x, top - h / 2, z, w, h, d, palette[style]);
  }
  bays.forEach(({ x, y, z, face: f, style, depth, deskZ, next }, i) => {
    const front = z + f * (depth / 2 - 0.08);
    const back = z - f * (depth / 2 - 0.43);
    const hue = [madder, slate, "#594331", green, charcoal][i % 5];
    b.box(x, y + 0.023, z, 3.15, 0.038, depth - 1.35, hue);
    for (const s of [-1, 1]) {
      b.box(x + s * 1.38, y + 0.05, z, 0.083, 0.032, depth - 1.5, brass);
      b.box(x + s * 2.08, y + 1.6, front, 0.25, 3.2, 0.3, limestone);
      for (const m of [0.2, 2.96]) b.box(x + s * 2.08, y + m, front, 0.46, 0.4, 0.47, ivory);
    }
    arch(b, x, y + 2.96, front, 2.08, limestone, 0.4);
    b.stamp("roof", [x, y + galleryRise, z], [1, 1, depth / 6], "#ffffff");
    for (const s of [-1, 1]) b.box(x, y + 4.15 + galleryRise, z + s * depth / 2, 6, 0.21, 0.17, oak);
    if (i % 2 === 0) ivy(b, x + 2.48, y + 4.61 + galleryRise, front + 0.35 * f, i);
    if (next) {
      // Tie beam and knee braces over the transverse aisle. The ends of the
      // beam land on the same two piers that carry the collision shell.
      for (const [end, inward] of [[front - f * 0.4, -f], [back + f * 0.37, f]]) {
        b.box(x + 3, y + 4.55, end, 0.83, 0.43, 1.09, limestone);
        b.beam([x + 3, y + 3.6, end], [x + 3, y + 4.96, end + inward * 1.55], 0.21, timber);
      }
    }
    // Recess the two panes between jambs, with a round transom above.
    const frame = back + .155 * f;
    const glass = i % 3 ? "#86a79d" : "#ebac56";
    b.box(x, y + 2, back, 1.41, 2.75, .18, charcoal);
    for (const s of [-1, 1]) {
      b.box(x + s * .3, y + 2, back + .11 * f, .49, 2.41, .055, glass);
      b.box(x + s * .67, y + 2, frame, .13, 2.74, .15, oak);
      b.box(x, y + 2 + .62 * s, frame, 1.26, .055, .08, copper);
    }
    b.box(x, y + 2, frame, 1.4, .12, .1, timber);
    b.box(x, y + .63, frame, 1.78, .15, .33, oak);
    b.box(x, y + 3.35, frame, 1.6, .12, .2, timber);
    // The lower halves of both discs sit behind the jambs and panes.
    b.box(x, y + 3.35, back + .025 * f, 1.44, .06, 1.44, oak, Math.PI / 2, Math.PI / 2, "post");
    b.box(x, y + 3.35, back + .069 * f, 1.13, .026, 1.13, glass, Math.PI / 2, Math.PI / 2, "post");
    for (const sign of [-1, 1]) b.beam([x, y + 3.35, frame], [x + sign * .4, y + 3.78, frame], .062, copper);
    b.box(x - 1.54, y + 1.13, deskZ, 1.96, 0.16, 1.25, timber);
    if (style === "canal") {
      for (let j = 0; j < 6; j++) b.box(x - 2.88 + j * 0.145, y + 2.6, front, 0.08, 5.2, 0.08, iron);
    } else if (i % 3 === 0) {
      // Leather bindings face the aisle. Let the pages show above and at the fore edge.
      for (let j = 0; j < 4; j++) {
        const bx = x - 2 + j * .24, h = .66 + rand(j + i) * .29;
        const cover = ["#3f6e72", "#984836", "#ac7438", "#454054"][(j + i) % 4];
        const cy = y + 1.21 + h / 2, spine = deskZ + .245 * f;
        b.box(bx, cy, deskZ - f * .02, .16, h - .052, .465, "#d7bd8d");
        for (const side of [-1, 1]) b.box(bx + side * .091, cy, deskZ, .026, h, .54, cover);
        b.stamp("post", [bx, cy, spine], [.21, h, .14], cover);
        for (const dy of [.1, .74, .84]) b.box(bx, y + 1.21 + h * dy, spine + .064 * f, .145, .021, .025, brass);
        b.box(bx, cy + .07, spine + .07 * f, .074, .074, .014, "#e1bb70", 0, Math.PI / 4);
      }
    } else {
      b.post(x - 1.54, y + 1.55, deskZ, .38, .68, copper, "band");
      b.post(x - 1.54, y + 1.843, deskZ, .405, .086, brass);
      b.post(x - 1.54, y + 1.89, deskZ, .329, .022, "#403525");
      for (let j = 0; j < 3; j++) b.spray(x - 1.54, y + 1.88 + j * .16, deskZ,
        .82 - j * .12, j === 2 ? "#a4a14a" : green, j * 2.4, .5);
    }
    // Salvaged chart drawers, bronze handles and braced wall panels.
    for (const h of [0.35, 0.8]) {
      b.box(x - 1.54, y + h, deskZ + f * 0.575, 1.63, 0.36, 0.06, timber);
      b.box(x - 1.54, y + h, deskZ + f * 0.63, 0.35, 0.09, 0.065, brass);
    }
    for (const s of [-1, 1]) {
      b.box(x + s * 2.55, y + 2.8, back + 0.11 * f, 0.24, 5.6, 0.26, oak);
      b.beam([x + s * 2.55, y + 3.95, back + f * 0.18], [x + s * 1.09, y + 5.42, back + f * 0.18], 0.16, timber);
    }
    b.box(x, y + 5.35, back + f * 0.18, 5.44, 0.28, 0.27, timber);
    if (i % 4 === 1 || style === "canal") {
      b.stamp("cask", [x + 2.05, y, deskZ + f * .9], [1, 1, 1], "#ffffff");
    }
    lamp(b, x + 2.53, y, front + 0.36 * f);
  });
}

function stairs(b: Workshop) {
  for (const { treads, railCount, dx, dz } of flights) {
    const start = treads[0],
      end = treads[railCount - 1];
    treads.forEach(({ x, z, top, w, d }, i) => {
      b.box(x, top - 0.25, z, w, 0.5, d, i % 4 ? limestone : "#8c8a74");
      b.box(x - dx * 0.22, top - 0.056, z, dx ? 0.08 : w, 0.1, dz ? 0.08 : d, ivory);
    });
    for (const side of [-1, 1]) {
      const a = (side * dz * start.w) / 2,
        c = (side * dx * start.d) / 2;
      b.beam([start.x + a, start.top + 0.88, start.z + c], [end.x + a, end.top + 0.88, end.z + c], 0.19, brass);
      b.beam([start.x + a, start.top - 0.24, start.z + c], [end.x + a, end.top - 0.24, end.z + c], 0.45, deep);
      treads.slice(0, railCount).forEach(({ x, z, top }, i) => {
        if (i % 4 === 0 || i === railCount - 1) b.box(x + a, top + 0.28, z + c, 0.18, 1.25, 0.18, timber);
      });
      // Mount a lantern on the end post below the sightline across the steps.
      const x = start.x + a,
        z = start.z + c;
      b.box(x, start.top + 0.4, z, 0.26, 0.36, 0.26, "#ffdd8b", 0, 0, "glow");
      for (const h of [0.18, 0.62]) b.box(x, start.top + h, z, 0.32, 0.08, 0.32, brass);
    }
  }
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
  // A compass rose on the summit and at the gate, visible from the high walks.
  for (const [x, y, z, r] of [
    [0, 12, 50, 2.98],
    [-29, 32, -5, 2.35],
    [21, 60, -49, 3.68],
    [35.5, 28, -19, 3.55],
  ]) {
    b.stamp("compass", [x, y, z], [r, 1, r], "#ffffff");
  }
}

export function architecture(b: Workshop) {
  casemates(b);
  for (const p of paving) pavingSlab(b, p);
  for (const side of [-1, 1]) {
    b.post(
      freight.x + side * 1.8,
      (freight.low + freight.high) / 2,
      freight.z,
      0.071,
      freight.high - freight.low,
      iron,
    );
  }
  interiors(b);
  stairs(b);
  turrets.forEach((t, i) => tower(b, t, i));
  entrances(b);
  passageInteriors(b);
  cathedral(b);
  lighthouse(b);
}

function passageInteriors(b: Workshop) {
  // High transoms leave the long views through the three customs doors free.
  for (const z of [-13, -7, -1.5]) {
    b.box(-32.15, 39.9, z, 16.8, 0.46, 0.44, oak);
    for (const side of [-1, 1]) {
      const x = -32.15 + side * 8.15;
      b.beam([x, 37.48, z], [x - side * 2.5, 39.98, z], 0.32, timber);
      b.box(x, 37.45, z, 0.56, 0.48, 0.76, limestone);
    }
  }
  // The runner turns east at the compass, continuing the paving onto the ship.
  for (const side of [-1, 1]) {
    b.box(-29 + side * 1.38, 32.014, -7.25, 0.088, 0.022, 16.8, brass);
    b.box(-26.33, 32.014, -5 + side * 1.38, 5.25, 0.022, 0.088, brass);
  }
  // Deep-set lights on the blind ends of the passages. Keep the sill above
  // the floor so these read as windows from either end, not extra doors.
  for (const [x, y, z, facing, tint] of [
    [-36.7, 32, -15.6, 1, verdigris], [-33.8, 32, -15.6, 1, madder],
    [-59.8, 26, -10.91, -1, green], [28.3, 22, -5.09, 1, verdigris],
    [32.7, 22, -5.09, 1, verdigris], [30.5, 22, 6.09, -1, madder],
    [36, 0, 1.61, 1, slate], [40.3, 0, 1.61, 1, slate],
    [36, 0, 23.39, -1, slate], [40.3, 0, 23.39, -1, slate],
  ] as const) {
    b.box(x, y + 2.55, z, 1.86, 2.52, 0.17, deep);
    for (const side of [-1, 1]) {
      b.box(x + side * 0.42, y + 2.6, z + facing * 0.09, 0.72, 2.18, 0.07, tint);
      b.box(x + side * 0.94, y + 2.57, z, 0.16, 2.55, 0.31, limestone);
    }
    b.box(x, y + 1.32, z, 2.28, 0.19, 0.52, ivory);
    b.box(x, y + 2.93, z + facing * 0.15, 1.84, 0.095, 0.08, brass);
    b.box(x, y + 3.81, z, 2.24, 0.23, 0.44, limestone);
  }
  for (const z of [5, 12.5, 20]) {
    b.box(38.05, 6.85, z, 11.8, 0.46, 0.48, oak);
    b.stone(43.69, 3.31, z, 0.28, 6.64, 0.92, limestone);
    b.beam([43.65, 4.7, z], [41.25, 6.95, z], 0.26, timber);
    for (const y of [0.45, 4.55, 6.41]) b.box(43.65, y, z, 0.4, 0.19, 1.24, stone);
  }
}

function entrances(b: Workshop) {
  for (const { x, z, w, h, acrossZ, y } of portals) {
    const radius = w * 0.5;
    const spring = y + h - radius;
    const depth = 0.95;
    for (const side of [-1, 1]) {
      const px = x + (acrossZ ? 0 : side * radius);
      const pz = z + (acrossZ ? side * radius : 0);
      b.stone(px, (y + spring) / 2, pz, 0.8, spring - y, 0.8, limestone);
      for (const level of [y + 0.22, spring]) b.box(px, level, pz, 1.05, 0.38, 1.05, ivory);
      if (side > 0) lamp(b, px, y + 1, pz);
    }
    arch(b, x, spring, z, radius, limestone, depth, acrossZ);
  }
  // A different pitch, verge and timber lining on each of the roofed passages.
  for (const { x1, x2, z1, z2, ceiling: top, roof } of chambers) {
    if (roof === "flat") continue;
    const w = x2 - x1,
      d = z2 - z1;
    const mid = (x1 + x2) / 2,
      z = (z1 + z2) / 2;
    for (const s of [-1, 1]) {
      for (let i = 0; i < Math.ceil(w / 2); i++)
        b.box(
          mid + s * (i + 0.5),
          top + 0.9 + (w / 2 - i - 0.5) * 0.57,
          z,
          1.32,
          0.32,
          d + 1.35,
          i % 2 ? slate : charcoal,
          0,
          -s * 0.518,
        );
      for (const k of [z1, z2]) {
        b.beam([mid, top + 0.9 + w * 0.285, k], [mid + s * (w * 0.5 + 0.7), top + 0.53, k], 0.35, copper);
        for (let i = 0; i < w / 2; i++)
          b.box(mid + s * (i + 0.5), top + 0.56 + (w / 2 - i) * 0.28, k, 1.02, 0.55 + (w / 2 - i) * 0.56, 0.5, timber);
      }
      b.box(mid, top + 0.18, z + (s * d) / 2, w + 1.6, 0.41, 1.11, limestone);
      b.box(mid + (s * w) / 2, top + 0.26, z, 0.96, 0.6, d + 1.1, stone);
    }
    for (let at = z1 + 1.7; at < z2; at += 3.5) b.box(mid, top - 0.15, at, w, 0.36, 0.32, timber);
    b.box(mid, top + 1 + w * 0.285, z, 0.37, 0.32, d + 1.6, brass);
  }
  // Salt store faces the arriving player. A weathered sail hangs to the left.
  arch(b, 0, 18.5, 55.3, 3.95, limestone, 1.7);
  arch(b, -8, 13.97, 32.85, 3.39, limestone, 1.59);
  for (const x of [-4.55, 4.55]) lamp(b, x, 12, 54);
  for (const x of [-4, 0, 4, 8, 10]) {
    b.stone(x, 18, 45.17, 0.88, 12, 0.6, limestone);
    for (const y of [12.42, 19.4, 23.6]) b.box(x, y, 45.35, 1.15, 0.39, 0.86, ivory);
    ivy(b, x, 23.3, 45.65, x);
  }
  for (const x of [-2, 2, 6]) {
    b.box(x, 18, 45.1, 2, 4.6, 0.3, deep);
    for (const s of [-1, 1]) b.box(x + s * 0.46, 18, 45.29, 0.73, 4.12, 0.1, verdigris);
    arch(b, x, 20.24, 45.28, 1, ivory, 0.45);
    b.box(x, 15.7, 45.29, 2.45, 0.28, 0.8, limestone);
    b.box(x, 18, 45.45, 1.98, 0.15, 0.2, timber);
  }
  for (const y of [13.1, 22.4, 25]) b.stone(3, y, 39, 15.73, 0.45, 12.68, limestone);
  for (let i = 0; i < 8; i++) b.stone(-3.7 + i * 1.92, 25.7, 45, 1.15, 1.12, 1.18, stone);
  for (const x of [-4.6, -11.4]) {
    b.stone(x, 15.6, 33, 0.84, 7.2, 1.8, limestone);
    lamp(b, x, 12, 34.1);
  }
  // Tie the timber storey to the door jambs. The braces stop above the arch.
  for (const x of [-38.6, -36.75, -29.35, -25.12]) {
    b.box(x, 25, 37.51, .26, 10, .33, timber);
    b.box(x, 20.52, 37.56, .43, 1, .42, limestone);
    for (const y of [21.09, 26.72, 29.42]) b.box(x, y, 37.56, .36, .14, .38, copper);
  }
  b.box(-31.8, 29.62, 37.56, 15.36, .28, .38, timber);
  for (const side of [-1, 1]) {
    b.beam([-33 + side * 3.61, 27.02, 37.54], [-33 + side * 1.54, 29.54, 37.54], .18, oak);
  }
  // Hang the two pieces on spars, with a clear view through the left window pane.
  for (const [x, y, z, w, h] of [[-27.5, 29.1, 37.96, 3.66, 6.08], [-27.7, 28.66, 25.16, 3.65, 5.24]]) {
    b.beam([x - w / 2 - .3, y, z], [x + w / 2 + .3, y, z], .13, oak);
    for (const side of [-1, 1]) {
      const end = x + side * (w / 2 + .19);
      b.box(end, y, z - .29, .15, .22, .73, copper);
    }
    for (let i = 0; i <= 8; i++) b.box(x + (i / 8 - .5) * w, y - .07, z + .07, .067, .34, .1, brass);
    b.stamp("hanging", [x, y - .06, z + .07], [w, h, 1], "#ffffff");
  }
  // Mending bench. Keep the drawers, bolt and bobbins over the solid plinth.
  for (let i = 0; i < 5; i++) b.box(-29.24 + i * .52, 21.27, 30, .502, .15, 5.63, i % 2 ? oak : "#936d46");
  for (const side of [-1, 1]) {
    for (const z of [28.18, 30, 31.82]) {
      b.box(-28.2 + side * 1.26, 20.68, z, .08, .77, 1.71, timber);
      b.box(-28.2 + side * 1.31, 20.73, z, .05, .075, .49, brass);
    }
    b.box(-28.2, 20.14, 30 + side * 2.69, 2.58, .22, .19, timber);
  }
  b.stamp("spool", [-28.02, 21.345, 30.26], [1, 1, 1], "#ffffff");
  b.stamp("spool", [-28.93, 21.345, 31.54], [.47, .5, .47], "#d7a477");
  b.stamp("spool", [-28.23, 21.345, 31.94], [.38, .49, .38], "#fdf1d7");
  b.box(-28.38, 21.37, 28.65, 1.92, .05, 1.61, madder);
  for (const side of [-1, 1]) b.box(-28.38 + side * .83, 21.402, 28.65, .057, .015, 1.61, ivory);
  b.box(-28.38, 21.63, 28.16, .5, 1.96, .5, "#ad5340", 0, Math.PI / 2, "cornice");
  b.box(-28.38, 21.63, 28.16, .14, 2.07, .14, oak, 0, Math.PI / 2, "post");
  for (const [x, y, z] of pathLamps) lamp(b, x, y, z);
  // Timber brackets follow the return around the watchroom's blind wall.
  for (const x of [-64, -61, -58, -55]) {
    b.beam([x, 18, -3.75], [x, 25.4, 2.4], 0.48, timber);
    b.beam([x, 18, -3.75], [x, 25.4, -9.7], 0.48, timber);
    b.box(x, 25.17, -3.75, 0.55, 0.69, 12.5, oak);
    b.box(x, 32.55, -3.75, 1.2, 3.1, 3.1, limestone);
  }
  for (const [x, y, z] of [
    [4, 32, 3],
    [16.75, 28, 2],
  ]) {
    const offset = x === 4 ? 2.35 : 2.1;
    for (const s of [-1, 1]) {
      const at = x + s * offset;
      b.box(at, y + 1, z, 0.14, 0.15, 15.5, brass);
      for (let j = -3; j <= 3; j++) b.post(at, y + 0.35, z + j * 2.5, 0.11, 1.6, timber);
    }
  }
  for (let i = 0; i < 90; i++) {
    const x = rand(i) * 10 - 6,
      z = 46 + rand(i + 33) * 8;
    if (Math.hypot(x, z - 50) < 3) continue;
    const size = .17 + .12 * rand(i + 53);
    b.box(x, 12.018, z, size, size, size, i % 2 ? leaf : copper, rand(i + 77) * tau, 0, "fallen");
  }
}

function cathedral(b: Workshop) {
  for (const x of [34, 41.5]) {
    for (const z of [-25, -18, -11]) {
      for (const y of [28.55, 29.1, 36, 37.2]) b.stone(x, y, z, 1.8, 0.45, 1.8, ivory);
      for (const side of [-1, 1]) b.post(x + side * 0.68, 33, z, 0.19, 8, limestone);
    }
  }
  for (const z of [-30, -23, -16, -9]) {
    arch(b, 37.5, 42.25, z, 6.25, limestone, 0.63);
    for (const side of [-1, 1]) {
      const x = 37.5 + side * 12;
      // The west bays open at deck and bridge height. Carry the ribs
      // on a lintel over each aperture instead of running a pier through it.
      if (side < 0 && (z === -9 || z === -30)) {
        const sill = z === -9 ? 35 : 46;
        b.stone(x, (sill + 49) / 2, z, 1, 49 - sill, 1.2, limestone);
        continue;
      }
      b.stone(x, 38.5, z, 1, 21, 1.2, limestone);
      b.beam([x, 41.15, z], [37.5 + side * 6.25, 42.35, z], 0.7, ivory);
      for (const h of [29, 37.7, 45.5]) b.box(x, h, z, 1.33, 0.51, 1.61, ivory);
      if (z === -9 || (side < 0 && z === -30)) continue;
      for (let j = -2; j <= 2; j++) {
        const h = 11 - Math.abs(j) * 1.55;
        b.box(
          x + side * 0.13,
          32 + h / 2,
          z + 3.5 + j * 0.86,
          0.32,
          h,
          0.78,
          [slate, verdigris, brass, madder, verdigris][j + 2],
        );
        b.box(x + side * 0.13, 32 + h / 2, z + 3.5 + j * 0.86 + 0.41, 0.38, h, 0.11, deep);
      }
    }
  }
  // Rose window and ribbed surrounds, visible from both heights in the nave.
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24;
    b.box(37.5 + Math.cos(a) * 4.5, 42.3 + Math.sin(a) * 4.5, -32.55, 1.18, 0.46, 0.62, limestone, 0, a + Math.PI / 2);
    b.beam(
      [37.5, 42.3, -32.43],
      [37.5 + Math.cos(a) * 4.34, 42.3 + Math.sin(a) * 4.34, -32.43],
      0.31,
      [brass, madder, verdigris, ivory][j % 4],
      0.14,
    );
  }
  for (const x of [37, 41]) {
    b.box(x, 38.03, -12, 0.1, 0.045, 18, brass);
    for (let i = 0; i < 7; i++) b.box(x, 38.07, -4 - i * 2.5, 0.18, 0.065, 0.18, ivory, 0.785);
  }
  b.box(39, 38.014, -12, 3.8, 0.027, 17, madder);
  for (const z of [-27, -19, -13, -6]) lamp(b, 41.6, 38, z);
}

function lighthouse(b: Workshop) {
  for (let i = 0; i < 12; i++) {
    const angle = (i * tau) / 12;
    b.box(22 + 3.76 * Math.sin(angle), 71, -56 + 3.76 * Math.cos(angle), 1.56, 3.51, 0.27, "#ffd896", angle, 0, "glow");
  }
  for (const y of [69, 73]) b.post(22, y, -56, 4.3, 0.33, brass);
  for (const s of [-1, 1]) {
    b.beam([31 + s * 0.73, 53, -41.4], [31 + s * 0.73, 59, -41.4], 0.1, brass);
    b.post(31 + s * 0.66, 53, -41.4, 0.55, 1.2, brass, "band");
  }
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18;
    b.box(31 + Math.cos(a) * 1.6, 55 + Math.sin(a) * 1.6, -40.47, 0.38, 0.53, 0.25, copper, 0, a);
  }
  b.beam([31, 55, -40.34], [31.8, 56.25, -40.34], 0.11, ivory);
  b.beam([31, 55, -40.34], [30.1, 55.5, -40.34], 0.14, brass);
}
