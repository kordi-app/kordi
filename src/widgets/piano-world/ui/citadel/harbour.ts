import { planters, mastX, mastZ, well, freight } from "../../engine/citadel";
import {
  Workshop,
  brass,
  ivory,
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
} from "./workshop";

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
  for (const [x, z, y] of planters) {
    b.post(x, y + 0.46, z, 1.17, 0.9, stone, "band");
    b.post(x, y + 0.96, z, 1.25, 0.21, limestone);
    b.post(x, y + 2, z, 0.27, 3, timber);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        r = rand(i) + 0.33;
      b.stamp(
        "rock",
        [x + Math.sin(a) * r, y + 3 + rand(i + 32) * 1.74, z + Math.cos(a) * r],
        [2.3, 2.34, 2.22],
        i % 3 ? green : leaf,
      );
      b.stamp("rock", [x + Math.sin(a), y + 1.3, z + Math.cos(a)], [0.59, 0.52, 0.58], i % 3 ? leaf : madder);
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18;
    const x = well.x + Math.sin(a) * well.r,
      z = well.z + Math.cos(a) * well.r;
    b.stone(x, 6, z, 0.94, 13.4, 0.93, stone);
    b.box(x, 12.87, z, 0.91, 0.37, 0.81, i === 5 ? brass : limestone, a);
  }
  for (const z of [25.2, 28.8]) {
    b.box(25, 1.9, z, 0.55, 5.6, 0.61, timber);
    b.box(25, 4, z, 0.87, 0.97, 0.43, iron);
  }
  b.post(well.x, 0.12, well.z, 2.37, 0.12, "#528481");
  // Recessed bars on the two sides of the jail, broken at the window to the well.
  for (const z of [-12.35, -0.55]) {
    for (let i = 0; i < 23; i++) {
      const x = 9 + i * 0.63;
      if (z < -10 ? x < 13 : x > 10 && x < 21.95) continue;
      b.box(x, 9.5, z, 0.16, 7, 0.14, iron);
    }
  }
  for (const [x, y, z] of [
    [-9, 6, -15],
    [-8, 6, -15],
    [-7, 6, -15],
    [13.6, 6, -11.8],
    [22, 6, -7],
    [31.8, 0, 9],
    [31.8, 0, 15],
    [15, 22, -14],
    [16, 22, -14],
  ]) {
    b.post(x, y + 1.1, z, 0.13, 2.2, timber);
    b.box(x, y + 2.1, z, 0.45, 0.66, 0.45, "#ffb55c", 0, 0, "glow");
    b.post(x, y + 2.55, z, 0.4, 0.28, iron, "spire4");
  }
  // Freight frame, with open access from the fixed apron on both floors.
  for (const s of [-1, 1]) {
    b.post(freight.x + s * 2.12, 33, freight.z, 0.2, 44, timber);
    for (const h of [12, 22, 32, 42, 52]) b.post(freight.x + s * 2.12, h + 0.36, freight.z, 0.26, 0.58, brass);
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
