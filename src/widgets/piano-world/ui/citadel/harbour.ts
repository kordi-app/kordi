import { planters, mastX, mastZ } from "../../engine/citadel";
import {
  Workshop,
  brass,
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

// Broken waterline, hanging gardens and the tidal piers under the district.
export function harbour(b: Workshop) {
  for (let i = 0; i < 88; i++) {
    const a = (i * tau) / 88;
    const h = 3 + rand(i) * 23,
      r = 81 + rand(i + 17) * 22;
    b.stamp("rock", [Math.cos(a) * r, h * 0.13 - 3, Math.sin(a) * r], [16, h, 19], i % 3 ? "#515a57" : "#6a7064");
  }
  for (const x of [-50, -38, -28, -3, 23, 39, 51]) {
    for (const z of [-31, -23, -3, 26, 44, 54]) {
      if ((x === -3 && z === -3) || (Math.abs(x) < 33 && z < 0)) continue;
      const y = z < -15 ? 30 : z < 25 && Math.abs(x) > 34 ? 20 : 11;
      b.stone(x, y / 2 - 2, z, 3.6, y + 4, 3.8, stone);
      b.box(x, y - 0.41, z, 4.21, 0.84, 4.42, limestone);
      for (let i = 0; i < 4; i++) b.stamp("rock", [x + rand(i) * 3, 0, z + rand(i + 1) * 4], [6, 8, 5], deep);
    }
  }
  for (let j = 0; j < 8; j++) {
    const x = -21 + j * 6;
    b.box(x, 0.17, 21.5, 4.8, 0.29, 0.37, charcoal);
    b.post(x, 1.1, 21.4, 0.21, 2.2, oak);
    b.post(x, 2.2, 21.4, 0.26, 0.13, brass);
    for (const z of [11, 21]) {
      b.box(x, 4, z, 0.54, 8, 0.51, timber);
      b.box(x, 6, z, 0.35, 0.65, 0.7, "#ffc36f", 0, 0, "glow");
    }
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
  for (let j = 0; j < 15; j++) {
    const x = 45 + rand(j + 32) * 19,
      z = -39 + rand(j + 1) * 5;
    b.post(x, 60.3, z, 0.43, 0.66, timber, "band");
    for (const y of [60.1, 60.53]) b.post(x, y, z, 0.455, 0.067, iron);
  }
}

export function vessel(b: Workshop) {
  // A carvel hull. Each strake narrows at stem and stern and toward the keel.
  const breadth = (x: number) => 4.46 * (1 - 0.9 * Math.pow(Math.abs(x / 26), 3));
  for (let i = 0; i < 26; i++) {
    const x = -25 + i * 2;
    for (let j = 0; j < 9; j++) {
      const w = breadth(x) * (1 - (j * j) / 102);
      const y = 31.49 - j * 0.56;
      b.box(x, y, -15, 2.05, 0.59, w * 2, j === 1 || j === 7 ? brass : j % 2 ? timber : "#624935");
      for (const s of [-1, 1]) {
        if (j === 3 && i % 2 === 0) {
          b.box(x, y, -15 + s * w, 0.8, 0.79, 0.11, brass, 0, 0.785);
          b.box(x, y, -15 + s * (w + 0.08), 0.59, 0.55, 0.11, charcoal, 0, 0.785);
        }
        if (j === 0 && i % 2 === 0) b.box(x, y + 0.52, -15 + s * w, 0.16, 1.2, 0.16, timber);
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 25; i++) {
      const x = -25 + i * 2;
      b.beam([x, 32.76, -15 + s * breadth(x)], [x + 2, 32.76, -15 + s * breadth(x + 2)], 0.14, brass);
    }
    // Both stays pull towards the towers. Anchor them on the tower side
    // of the hull so neither cuts diagonally through the walking lane.
    for (const x of [11, 17]) {
      const z = -15 - breadth(x);
      const y = 31.49;
      b.beam([s * x, y, z], [s * 34, 54, -35], 0.21, iron);
      for (let i = 0; i < 14; i++) {
        const t = i / 14;
        b.box(
          s * (x + (34 - x) * t),
          y + (54 - y) * t,
          z + (-35 - z) * t,
          0.36,
          0.43,
          0.4,
          brass,
          0,
          s * 0.34,
        );
      }
    }
  }
  b.beam([-17, 27, -15], [17, 27, -15], 0.84, charcoal);
  // Offset the rig from the walking line along the centre of the deck.
  for (const x of mastX) {
    const n = x / 13,
      z = mastZ,
      h = n === 0 ? 16 : 11;
    b.post(x, 32 + h * 0.5, z, 0.26, h, timber);
    b.post(x, 32 + h, z, 0.4, 0.56, brass);
    b.box(x, 32 + h - 2, z, 11.95, 0.22, 0.23, oak);
    for (let i = 0; i < 15; i++) {
      const dx = (i - 7) * 0.72;
      const drop = 5.8 + 1.52 * Math.cos(dx * 0.315);
      const front = z + 1.26 * Math.cos(dx * 0.26);
      b.box(
        x + dx,
        30 + h - drop * 0.5,
        front,
        0.76,
        drop,
        0.24,
        i === 0 || i === 14 ? ivory : i % 2 ? slate : verdigris,
      );
      b.box(x + dx, 30 + h - drop, front, 0.76, 0.2, 0.27, brass);
    }
    b.box(x, 26.6 + h, z + 1.57, 2.27, 2.27, 0.14, ivory, 0, 0.785);
    b.box(x, 26.6 + h, z + 1.68, 1.45, 1.45, 0.12, slate, 0, 0.785);
    b.box(x, 31.7 + h, z, 3, 0.66, 0.12, madder);
    for (const s of [-1, 1]) b.beam([x, 32 + h, z], [x + s * 8, 32.5, z], 0.063, iron);
  }
  b.beam([-1, 27, -15], [0, 23, -15], 0.24, iron);
  b.beam([-2, 25, -15], [2, 25, -15], 0.22, brass);
  for (const s of [-1, 1]) b.beam([0, 23, -15], [s * 1.8, 24, -15], 0.36, brass);
}
