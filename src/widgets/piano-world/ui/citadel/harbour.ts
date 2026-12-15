import { planters, mastX, mastZ, well, freight, dockLamps, freightPosts, wheelCentre } from "../../engine/citadel";
import {
  Workshop,
  brass,
  ivory,
  type Point,
  iron,
  charcoal,
  oak,
  rand,
  limestone,
  madder,
  stone,
  tau,
  slate,
  timber,
} from "./workshop";

function planterTree(b: Workshop, x: number, y: number, z: number) {
  const seed = x * 71 + z * 13;
  const angle = rand(seed) * tau;
  const point = (a: number, radius: number, h: number): Point => [
    x + Math.cos(a) * radius,
    y + h,
    z + Math.sin(a) * radius,
  ];
  const gold = rand(seed + 7) > 0.47;
  const palette = gold ? ["#984f20", "#df802b", "#f0aa33", "#ffdb60"] : ["#526128", "#7b8d32", "#adab39", "#e8c44d"];

  b.post(x, y + 0.47, z, 1.17, 0.84, stone, "band");
  b.post(x, y + 0.14, z, 1.16, 0.19, limestone);
  b.post(x, y + 0.82, z, 1.2, 0.08, brass);
  b.post(x, y + 0.96, z, 1.25, 0.21, limestone);
  b.post(x, y + 1.07, z, 1.08, 0.05, "#393528");
  const base = point(angle, 0.04, 1.04);
  const fork = point(angle, 0.24, 2.32);
  const heart = point(angle + 1.9, 0.13, 3.64);
  b.branch(base, fork, 0.38, "#52402e");
  b.branch(fork, heart, 0.24, "#685039");
  for (let j = 0; j < 9; j++) {
    const a = angle + j * 2.4;
    b.branch(point(a, 0.12, 1.41), point(a, 0.82, 1.08), 0.13, "#594634");
    b.spray(...point(a, 0.82, 1.16), 0.54, j % 2 ? "#76803b" : "#959542", a, -0.34);
    if (j % 2) {
      b.spray(...point(a, 1.13, 1.02), 0.39, "#a99638", a, -1);
      b.spray(...point(a, 1.21, 0.81), 0.25, "#968235", a, -1.22);
    }
    const t = j / 8;
    const shoulder = point(a, 0.62 + rand(seed + j) * 0.36, 2.8 + t * 1.42);
    const reach = (1.43 + rand(seed + j * 2) * 0.53) * (1 - t ** 4 * 0.6);
    const height = 3.18 + t * 1.96 + rand(seed + j * 4) * 0.38;
    const tip = point(a, reach, height);
    b.branch(j < 4 ? fork : heart, shoulder, 0.14 - t * 0.054, "#5f4933");
    b.branch(shoulder, tip, 0.086, "#775938");
    for (let k = -2; k <= 2; k++) {
      const u = rand(seed + 37 * j + k);
      const end = point(a + k * 0.21, reach * (0.7 + u * 0.52), height + u * 0.63 - Math.abs(k) * 0.16);
      b.branch(k % 2 ? tip : shoulder, end, 0.036, "#82663a");
      const color = palette[Math.min(3, Math.floor(t * 1.4 + u * 2.8))];
      b.spray(...end, 0.89 + u * 0.46, color, a + k, (u - 0.55) * 0.91);
      if (!k) b.spray(...tip, 1.04, palette[1], a, -0.4);
    }
  }
}

// Broken waterline, hanging gardens and the tidal piers under the district.
export function harbour(b: Workshop) {
  for (let i = 0; i < 88; i++) {
    const a = (i * tau) / 88;
    const h = 3 + rand(i) * 23,
      r = 81 + rand(i + 17) * 22;
    b.stamp("rock", [Math.cos(a) * r, h * 0.13 - 3, Math.sin(a) * r], [16, h, 19], i % 3 ? "#515a57" : "#6a7064");
  }
  for (let i = 0; i < 230; i++) {
    const x = rand(i * 2) * 156 - 78,
      z = rand(i * 2 + 1) * 130 - 65;
    b.box(x, -0.35, z, rand(i + 310) * 4 + 0.45, 0.021, 0.07, i % 3 ? "#748d82" : "#abaf90");
  }
  for (const [x, z, y] of planters) planterTree(b, x, y, z);
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18;
    const x = well.x + Math.sin(a) * well.r,
      z = well.z + Math.cos(a) * well.r;
    b.stone(x, 6, z, 0.94, 13.4, 0.93, stone);
    b.box(x, 12.87, z, 0.91, 0.37, 0.81, i === 5 ? brass : limestone, a);
  }
  // The walkable collision surface spans the mouth. Show the ironwork
  // under the player's feet while leaving the water visible below.
  for (let i = -5; i <= 5; i++) {
    const at = i * 0.38;
    const span = 2 * Math.sqrt((well.r - 0.27) ** 2 - at ** 2);
    b.box(well.x + at, 12.95, well.z, 0.089, 0.1, span, iron);
    b.box(well.x, 12.91, well.z + at, span, 0.08, 0.085, charcoal);
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18;
    const x = well.x + Math.sin(a) * 2.09,
      z = well.z + Math.cos(a) * 2.09;
    b.box(x, 12.99, z, 0.76, 0.1, 0.14, iron, a);
    b.post(x, 13.04, z, 0.044, 0.04, brass);
  }
  for (const side of [-1, 1]) {
    const z = wheelCentre[2] + side * 1.8;
    b.box(wheelCentre[0], 1.9, z, 0.55, 5.6, 0.61, timber);
    b.box(wheelCentre[0], wheelCentre[1], z, 0.87, 0.97, 0.43, iron);
  }
  b.post(well.x, 0.12, well.z, 2.37, 0.12, "#528481");
  // Recessed bars on the two sides of the jail, broken at the window to the well.
  for (const z of [-12.05, -0.55]) {
    for (let i = 0; i < 23; i++) {
      const x = 9 + i * 0.63;
      if (z < -10 ? x < 13 : x > 10 && x < 21.95) continue;
      b.box(x, 9.5, z, 0.16, 7, 0.14, iron);
    }
  }
  for (const [x, y, z] of dockLamps) {
    b.post(x, y + 1.1, z, 0.13, 2.2, timber);
    b.box(x, y + 2.1, z, 0.45, 0.66, 0.45, "#ffb55c", 0, 0, "glow");
    b.post(x, y + 2.55, z, 0.4, 0.28, iron, "spire4");
  }
  // Freight frame, with open access from the fixed apron on both floors.
  for (const x of freightPosts) {
    b.post(x, 33, freight.z, 0.2, 44, timber);
    for (const h of [12, 22, 32, 42, 52]) b.post(x, h + 0.36, freight.z, 0.26, 0.58, brass);
  }
  b.box(freight.x, 55.2, freight.z, 5.1, 0.6, 0.8, oak);
  for (const [x, z, w, y] of [
    [-27, 5, 10, 28],
    [-21, 10, 10, 24],
    [-17, 15, 9, 20],
    [-12, 19, 10, 16],
    [45, 0, 5, 34],
    [50, 0, 5, 30],
    [56, 0, 6, 26],
  ]) {
    for (const s of [-1, 1]) {
      const bx = x + s * (w / 2 - 0.3);
      b.beam([bx, y - 0.28, z + 1.9], [bx, y - 3.9, z - 1.9], 0.23, timber);
      b.box(bx, y - 2.15, z - 1.9, 0.25, 4.25, 0.3, oak);
      b.box(x, y - 0.29, z + s * 1.82, w, 0.36, 0.3, timber);
    }
    for (let i = 0; i < 8; i++) {
      const dx = x - w / 2 + (w * (i + 0.5)) / 8;
      b.box(dx, y + 0.015, z, w / 8, 0.042, 4, i % 2 ? madder : "#c5a579");
      b.box(dx, y - 0.24, z + 1.98, w / 8, 0.54, 0.13, i % 2 ? madder : "#c5a579");
    }
  }
}

export function vessel(b: Workshop) {
  // A breach along the port side must stay open through every strake of
  // the hull, down to the broken mast on the prison walkway.
  const breadth = (x: number) => 4.35 - 2.32 * Math.pow(Math.abs((x + 9) / 12), 3);
  for (let i = 0; i < 24; i++) {
    const x = i - 20.5,
      split = x > -13 && x < -3;
    for (let j = 0; j < 9; j++) {
      const r = breadth(x) * (1 - (j * j) / 102);
      const y = 31.26 - j * 0.54;
      const port = split ? -10 - Math.min(2.45, r) : -10 - r;
      b.box(
        x,
        y,
        (port - 10 + r) / 2,
        1.03,
        0.57,
        -10 + r - port,
        j === 1 || j === 7 ? brass : j % 2 ? timber : "#644937",
      );
      if (j === 3 && i % 2 === 0) {
        b.box(x, y, -10 + r, 0.78, 0.78, 0.13, brass, 0, 0.785);
        b.box(x, y, -9.92 + r, 0.54, 0.54, 0.13, charcoal, 0, 0.785);
      }
    }
    for (const s of [-1, 1]) {
      if (i > 20 || (i < 4 && s === 1) || (s < 0 && x > -13 && x < -9)) continue;
      const edge = (u: number) => -10 + s * (s < 0 && split ? 2.47 : breadth(u));
      const z = edge(x);
      b.post(x, 32.02, z, 0.09, 1.55, timber);
      b.beam([x - 0.51, 32.76, edge(x - 0.51)], [x + 0.51, 32.76, edge(x + 0.51)], 0.13, brass);
    }
  }
  b.beam([-19, 27, -10], [2, 27, -10], 0.86, charcoal);
  b.beam([-8, 24, -15.7], [-8, 32, mastZ], 0.6, timber);
  for (const y of [7, 7.5, 8, 26, 26.5, 27]) b.post(-8, y, -15.7, 0.61, 0.26, brass);
  for (const [x, z, tx, tz, h] of [
    [-18, -13, -36, -24, 39],
    [1, -13, 24, -22, 46],
    [-17, -8, -41, 2, 41],
  ]) {
    const anchor = z === -8 ? 41 : 31;
    b.beam([x, anchor, z], [tx, h, tz], 0.16, iron);
    for (let j = 0; j < 18; j++) {
      const k = j / 18;
      b.box(x + (tx - x) * k, anchor + (h - anchor) * k, z + (tz - z) * k, 0.27, 0.35, 0.25, brass, 0, k);
    }
  }
  for (const x of mastX) {
    const z = mastZ,
      h = x === -8 ? 16 : 11;

    b.post(x, 32 + h, z, 0.4, 0.56, brass);
    b.box(x, 32 + h - 2, z, 11.95, 0.22, 0.23, oak);
    for (let i = 0; i < 15; i++) {
      const dx = (i - 7) * 0.72;
      const drop = 4.2 + 1.52 * Math.cos(dx * 0.315) - (i === 4 || i === 6 ? 2.3 : rand(i));
      const front = z + 1.26 * Math.cos(dx * 0.26);
      b.box(
        x + dx,
        30 + h - drop * 0.5,
        front,
        0.76,
        drop,
        0.24,
        i === 0 || i === 14 ? madder : i % 2 ? ivory : "#c6a775",
      );
      b.box(x + dx, 30 + h - drop, front, 0.76, 0.2, 0.27, brass);
    }
    b.box(x, 26.6 + h, z + 1.57, 2.27, 2.27, 0.14, ivory, 0, 0.785);
    b.box(x, 26.6 + h, z + 1.68, 1.45, 1.45, 0.12, slate, 0, 0.785);
    b.box(x, 31.7 + h, z, 3, 0.66, 0.12, madder);
    for (const s of [-1, 1]) b.beam([x, 32 + h, z], [x + s * 5, 34.5, z], 0.063, iron);
  }
  b.beam([-9, 27, -10], [-8, 23, -10], 0.24, iron);
  b.beam([-10, 25, -10], [-6, 25, -10], 0.22, brass);
  for (const s of [-1, 1]) b.beam([-8, 23, -10], [-8 + s * 1.8, 24, -10], 0.36, brass);
}
