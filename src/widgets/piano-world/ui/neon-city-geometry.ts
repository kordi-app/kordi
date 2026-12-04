import * as THREE from "three";
import { mergeParts, paint } from "./island/shared";
import { NEON_QUAY, type NeonShop } from "../engine/neon-city";

type Point = [number, number, number];
const teal = "#78f5e6";
const rose = "#ff709d";
const amber = "#ffc27d";
const ink = "#25304a";

/** Bake each block's metalwork and its luminous panels into two reusable meshes. */
class Block {
  readonly lit: THREE.BufferGeometry[] = [];
  readonly shell: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color: string, glow = false) {
    (glow ? this.lit : this.shell).push(paint(g, color));
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, glow = false) {
    this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, glow);
  }
  pipe(a: Point, b: Point, radius: number, color: string, glow = false, endRadius = radius) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const span = end.sub(start);
    const g = new THREE.CylinderGeometry(endRadius, radius, span.length(), 7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, span.clone().normalize()));
    g.translate(start.x + span.x / 2, start.y + span.y / 2, start.z + span.z / 2);
    this.add(g, color, glow);
  }
  disc(x: number, y: number, z: number, r: number, color: string, glow = false) {
    this.add(new THREE.CircleGeometry(r, 36).translate(x, y, z), color, glow);
  }
  ring(x: number, y: number, z: number, radius: number, thickness: number, color: string, glow = false) {
    this.add(new THREE.RingGeometry(radius - thickness, radius, 48).translate(x, y, z), color, glow);
  }
  finish() {
    const shell = mergeParts(this.shell);
    const lit = mergeParts(this.lit);
    return {
      shell,
      lit,
      dispose() {
        shell.dispose();
        lit.dispose();
      },
    };
  }
}

function glassFront(b: Block, w: number, front: number, color: string) {
  const bays = Math.round(w / 1.4),
    span = (w - 0.65) / bays;
  for (let i = 0; i < bays; i++) {
    const x = -(w - 0.65) / 2 + span * (i + 0.5);
    b.box(x, 1.18, front + 0.045, span - 0.09, 1.88, 0.08, ink);
    b.box(x, 1.27, front + 0.095, span - 0.19, 1.58, 0.035, color, true);
    b.box(x, 1.76, front + 0.13, span - 0.15, 0.065, 0.05, ink);
    b.box(x, 0.39, front + 0.14, span - 0.1, 0.14, 0.06, "#56637a");
    if (i === 1) {
      b.box(x + span * 0.22, 1.1, front + 0.17, 0.055, 0.36, 0.08, amber, true);
    }
  }
}

export function shopGeometry(shop: NeonShop) {
  const b = new Block();
  const { w, h, d, kind } = shop,
    f = d / 2;
  const color = { motel: "#d48b9d", noodles: "#996658", records: "#669eac", workshop: "#66678b" }[kind];
  b.box(0, h / 2, 0, w, h, d, color);
  b.box(0, 0.1, 0.23, w + 0.65, 0.2, d + 0.75, "#647188");
  b.box(0, h + 0.04, 0, w + 0.3, 0.16, d + 0.24, "#d9b6af");
  b.box(0, h + 0.13, -0.02, w - 0.18, 0.1, d - 0.22, ink);
  glassFront(b, w, f, { motel: "#6bb0b6", noodles: "#d6956b", records: "#ae84b4", workshop: "#7391a8" }[kind]);
  if (kind === "motel") {
    for (const y of [2.65, 4.42, 6.25]) {
      b.box(0, y, 0.22, w + 0.65, 0.18, d + 0.61, "#edc1ad");
      b.box(0, y + 0.025, f + 0.55, w + 0.54, 0.05, 0.035, teal, true);
    }
    for (const y of [3.37, 5.15]) {
      for (const x of [-3.04, -1.42, 0.2, 1.82, 3.38]) {
        b.box(x, y, f + 0.045, 1.18, 1.0, 0.08, "#4c566f");
        b.box(x, y + 0.06, f + 0.085, 0.91, 0.76, 0.042, x < 0 ? "#ffc5a4" : "#81afb0", true);
        for (let j = 0; j < 3; j++) b.box(x + 0.22, y + 0.26 - j * 0.13, f + 0.116, 0.4, 0.048, 0.018, "#a99da0");
        b.box(x - 0.08, y + 0.05, f + 0.12, 0.055, 0.8, 0.04, "#6f727e");
        b.box(x, y - 0.32, f + 0.48, 1.3, 0.08, 0.09, "#eee0ca");
      }
    }
    b.box(1.2, h + 0.58, -0.3, 3.5, 0.94, 1.65, "#b58a9e");
    b.box(1.2, h + 1.02, -0.3, 3.12, 0.18, 1.42, "#f7b8b2");
    b.disc(1.2, h + 1.1, 0.58, 1.02, "#e78e99", true);
    for (let j = 0; j < 4; j++) b.box(1.2, h + 0.62 + j * 0.16, 0.6, 1.85, 0.075, 0.04, "#dfc0aa");
    for (const side of [-1, 1]) {
      const edge = side * (w / 2 - 0.45);
      for (let j = 0; j < 3; j++) b.box(edge + side * j * 0.12, 4.7, f + 0.045, 0.055, 2.85 - j * 0.22, 0.1, "#f5c7c3");
    }
    b.box(-3.02, h + 0.61, -0.1, 0.37, 1.14, 0.4, "#92787f");
    b.box(-3.02, h + 1.48, -0.1, 2.24, 1.15, 0.42, "#8a4869");
    for (let i = 0; i < 3; i++)
      b.box(-2.98, h + 1.23 + i * 0.22, 0.14, 2.4 - i * 0.2, 0.07, 0.05, i === 2 ? amber : rose, true);
    b.box(-3.14, 3.34, f + 0.27, 1.42, 4.5, 0.45, "#543d60");
    b.box(-3.14, 3.34, f + 0.51, 1.32, 4.36, 0.045, rose, true);
    b.box(-3.14, 3.34, f + 0.54, 1.15, 4.15, 0.035, "#342f4e");
    b.box(0.2, 2.39, f + 0.4, w - 1.1, 0.28, 1.3, "#db9c9c");
  } else if (kind === "noodles") {
    b.box(0, 2.42, f + 0.47, w + 0.36, 0.19, 1.35, "#a34253");
    for (let i = 0; i < 15; i++) {
      const x = ((i - 7) * w) / 15;
      b.box(x, 2.35, f + 1.04, w / 15 - 0.015, i % 3 === 0 ? 0.43 : 0.36, 0.11, i % 3 === 0 ? "#eab896" : "#dd616e");
    }
    b.box(0.28, 0.8, f + 0.43, 4.9, 0.13, 0.62, "#d3a07c");
    for (const x of [-2.8, -1.15, 1.4, 2.86]) {
      b.pipe([x, 2.35, f + 0.75], [x, 2.05, f + 0.75], 0.025, ink);
      b.add(new THREE.SphereGeometry(0.23, 10, 7).scale(1, 1.25, 1).translate(x, 1.93, f + 0.75), "#ffad73", true);
      b.box(x, 1.65, f + 0.75, 0.14, 0.08, 0.14, ink);
    }
    for (let i = 0; i < 2; i++) {
      b.box(-2.3 + i * 1.25, h + 0.4, -0.1, 0.96, 0.64, 0.88, "#7b8190");
      for (let j = 0; j < 4; j++) b.box(-2.59 + i * 1.25 + j * 0.19, h + 0.43, 0.35, 0.07, 0.3, 0.03, ink);
    }
  } else if (kind === "records") {
    b.box(0, 2.5, f + 0.47, w + 0.5, 0.28, 1.35, "#76a7a7");
    b.box(0, 2.52, f + 1.16, w + 0.5, 0.075, 0.04, teal, true);
    const x = -w * 0.29;
    b.disc(x, h - 0.4, f + 0.13, 1.53, "#30344e");
    for (const r of [0.76, 1.04, 1.26, 1.46]) b.ring(x, h - 0.4, f + 0.16, r, 0.035, r > 1.4 ? rose : "#677393", true);
    b.disc(x, h - 0.4, f + 0.18, 0.42, "#f77b87", true);
    b.disc(x, h - 0.4, f + 0.21, 0.08, ink);
  } else {
    for (let i = 0; i < 8; i++) b.box(0, 2.94 + i * 0.22, f + 0.14, w - 0.6, 0.075, 0.16, "#9bb4ba");
    b.box(0, 2.48, f + 0.13, w + 0.1, 0.08, 0.24, teal, true);
  }
  return b.finish();
}

function noise(i: number, salt: number) {
  const x = Math.sin(i * 73.19 + salt * 17.03) * 8237.19;
  return x - Math.floor(x);
}

function tower(b: Block, i: number, x: number, z: number, w: number, h: number, d: number) {
  const shade = ["#41405e", "#4e4965", "#514954", "#39445e", "#55425a"][i % 5];
  b.box(x, h / 2, z, w, h, d, shade);
  b.box(x, h + 0.3, z, w * 0.78, 0.58, d * 0.79, shade);
  if (i % 3 === 0) {
    b.box(x, h + 0.95, z, w * 0.45, 1.4, d * 0.48, shade);
    b.pipe([x, h + 1.54, z], [x, h + 3.3, z], 0.08, shade);
    b.box(x, h + 3.3, z, 0.17, 0.15, 0.17, rose, true);
  }
  const front = z + d / 2 + 0.035,
    rows = Math.floor(h / 1.5),
    cols = Math.floor(w / 1.25);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (noise(row * 17 + col, i) < 0.39) continue;
      const tint = ["#a4b2c3", "#91b4c6", "#cd9ca7", "#deb18e"][Math.floor(noise(row, i + col) * 4)];
      b.box(x - w / 2 + ((col + 0.65) * w) / cols, 1.0 + row * 1.44, front, (w / cols) * 0.49, 0.33, 0.045, tint, true);
    }
  }
  // Crown outlines and stepped shoulders break up the office blocks against the horizon.
  if (i % 4 === 2) {
    for (const side of [-1, 1]) {
      b.box(x + side * w * 0.43, h * 0.65, front, 0.1, h * 0.66, 0.06, teal, true);
      b.box(x + side * w * 0.32, h + 0.34, z + d * 0.4, 0.1, 0.54, 0.06, teal, true);
    }
    b.box(x, h + 0.6, z + d * 0.4, w * 0.66, 0.09, 0.06, teal, true);
  } else if (i % 4 === 0) {
    for (let band = 0; band < 3; band++)
      b.box(x, h - 0.35 - band * 0.33, front, w * 0.91, 0.075, 0.06, band === 0 ? rose : "#a98da7", true);
  } else if (i % 4 === 1) {
    b.box(x + w * 0.2, h * 0.66, front + 0.12, w * 0.24, h * 0.55, 0.17, "#493850");
    for (let j = 0; j < 5; j++) {
      const y = h * 0.47 + j * 0.56;
      b.box(x + w * 0.2, y, front + 0.23, w * 0.15, 0.12, 0.035, "#e49fbb", true);
    }
  }
}

export function skylineGeometry() {
  const b = new Block();
  b.box(0, -0.75, -57, 151, 1.5, 42, "#42465b");
  for (let i = 0; i < 22; i++) {
    const rear = i < 12,
      j = rear ? i : i - 12;
    const x = -58 + j * (rear ? 10.2 : 12.6) + noise(i, 1) * 2.8;
    tower(
      b,
      i,
      x,
      rear ? -55 - noise(i, 2) * 12 : -38 - noise(i, 2) * 6,
      5 + noise(i, 3) * 5,
      5 + noise(i, 4) * (rear ? 20 : 12),
      4 + noise(i, 5) * 4,
    );
  }
  for (let i = 0; i < 6; i++) tower(b, i + 22, -41 - noise(i, 7) * 5, -24 + 7.8 * i, 5.3, 7 + noise(i, 4) * 8, 4.8);
  for (let i = 0; i < 4; i++) tower(b, i + 30, 44 + noise(i, 1) * 4, -35 + 7 * i, 5, 6 + noise(i, 8) * 8, 5);
  // A continuous railway deck and paired piers trace the waterfront behind the walkable blocks.
  b.box(0, 4.23, -31.8, 100, 0.43, 2.15, "#51516a");
  for (const z of [-32.7, -30.89]) {
    b.box(0, 4.6, z, 100, 0.45, 0.13, "#7f8191");
    b.box(0, 4.59, z + 0.08, 100, 0.055, 0.035, "#9fa7cb", true);
  }
  for (let x = -44; x <= 44; x += 9) {
    b.box(x, 1.98, -31.8, 0.82, 3.98, 0.93, "#545971");
    b.box(x, 3.77, -31.8, 2.45, 0.41, 1.73, "#626980");
  }
  return b.finish();
}

export function trainGeometry() {
  const b = new Block();
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 3.45;
    b.box(x, 0.71, 0, 3.3, 1.12, 1.06, "#c08ba5");
    b.box(x, 0.41, 0, 3.31, 0.26, 1.08, "#576181");
    b.box(x, 1.25, 0, 3.11, 0.13, 0.98, "#ded5c5");
    for (let j = 0; j < 5; j++)
      b.box(x + (j - 2) * 0.54, 0.88, 0.541, 0.43, 0.43, 0.03, j % 3 === 0 ? "#ffe6b2" : "#96dbdf", true);
    b.box(x, 0.45, 0.56, 3.28, 0.073, 0.02, rose, true);
  }
  b.box(5.11, 0.62, 0, 0.06, 0.13, 0.67, amber, true);
  return b.finish();
}

function palm(b: Block, x: number, z: number, h: number, seed: number) {
  const lean = (noise(seed, 3) - 0.5) * 1.15;
  const shoulder: Point = [x + lean, h, z - 0.24];
  b.pipe([x, 0.13, z], [x + lean * 0.27, h * 0.54, z], 0.22, "#735f72", false, 0.145);
  b.pipe([x + lean * 0.27, h * 0.54, z], shoulder, 0.155, "#85777d", false, 0.12);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + seed,
      length = 1.85 + noise(i, seed) * 1.1;
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const points: number[] = [];
    for (let j = 0; j < 7; j++) {
      const t = (j + 0.25) / 7;
      const arch = Math.sin(t * Math.PI) * 0.58 - t * t * 0.76;
      const bx = shoulder[0] + dx * length * t,
        by = h + arch,
        bz = shoulder[2] + dz * length * t;
      for (const side of [-1, 1]) {
        const spread = (0.18 + Math.sin(t * Math.PI) * 0.32) * side;
        points.push(
          bx,
          by,
          bz,
          bx + dx * 0.33,
          by + 0.03,
          bz + dz * 0.33,
          bx + dx * 0.48 - dz * spread,
          by - 0.31,
          bz + dz * 0.48 + dx * spread,
        );
      }
    }
    // Slender midrib blade joins the leaflets; the folded crown keeps its curved silhouette at a distance.
    for (let j = 0; j < 6; j++) {
      const t = j / 6,
        next = (j + 1) / 6,
        width = 0.05 + Math.sin(t * Math.PI) * 0.085;
      const ax = shoulder[0] + dx * length * t,
        az = shoulder[2] + dz * length * t;
      const ax2 = shoulder[0] + dx * length * next,
        az2 = shoulder[2] + dz * length * next;
      const ay = h + Math.sin(t * Math.PI) * 0.58 - t * t * 0.76;
      const by = h + Math.sin(next * Math.PI) * 0.58 - next * next * 0.76;
      points.push(ax - dz * width, ay, az + dx * width, ax + dz * width, ay, az - dx * width, ax2, by, az2);
    }
    const leaves = new THREE.BufferGeometry();
    leaves.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    leaves.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((points.length / 3) * 2), 2));
    leaves.computeVertexNormals();
    b.add(leaves, ["#387e80", "#427c86", "#527d85", "#419286"][i % 4]);
    const mid: Point = [shoulder[0] + dx * length * 0.48, h + 0.42, shoulder[2] + dz * length * 0.48];
    b.pipe(shoulder, mid, 0.075, "#467778", false, 0.048);
    b.pipe(mid, [shoulder[0] + dx * length, h - 0.67, shoulder[2] + dz * length], 0.045, "#467778", false, 0.015);
  }
}

export function streetGeometry() {
  const b = new Block();
  const { x: shore, z: quay } = NEON_QUAY;
  // The deck and boardwalk meet at the same elevation. Keep the path to the stalls open.
  b.box(shore, -0.19, (quay - 29) / 2, 0.39, 0.48, quay + 29, "#91a1ab");
  b.box((shore + 35) / 2, -0.19, quay, 35 - shore, 0.48, 0.36, "#91a1ab");
  for (let z = -27.8; z <= quay; z += 2.5) {
    b.box(shore - 0.1, 0.5, z, 0.09, 0.97, 0.09, "#84959c");
    if (Math.round((z + 27.8) / 2.5) % 3 === 0) b.box(shore - 0.1, 0.97, z, 0.13, 0.12, 0.13, teal, true);
  }
  for (const h of [0.36, 0.88]) {
    b.box(shore - 0.1, h, (quay - 28) / 2, 0.062, 0.06, quay + 28, "#788899");
    b.box((shore + 35) / 2, h, quay + 0.12, 35 - shore, 0.06, 0.06, "#81909d");
  }
  for (let x = shore; x < 35; x += 2.35) b.box(x, 0.5, quay + 0.12, 0.1, 0.98, 0.1, "#86959e");
  for (let i = 0; i < 8; i++) {
    const x = shore + 0.84 + i * 1.68;
    b.box(x, 0.027, quay + 0.46, 0.9, 0.026, 0.1, i % 2 ? ink : amber);
  }
  for (const [x, z, h, id] of [
    [-29, 1.7, 5.8, 1],
    [-17.1, -2, 4.7, 2],
    [-4.9, -10.3, 5.4, 4],
    [6.9, -12.9, 5.8, 5],
    [20.2, -16.0, 5.45, 7],
    [19.9, -4.1, 4.8, 8],
    [15, 13.25, 5.2, 9],
    [-22, -18.3, 5.05, 11],
    [-27, -15.4, 4.8, 12],
    [-17.6, -23.5, 5.3, 13],
    [32.8, 17.5, 5.16, 14],
  ]) {
    palm(b, x, z, h, id);
    b.box(x, 0.04, z, 1.25, 0.08, 1.25, "#535b72");
  }
  for (const [x, z] of [
    [-30.2, 3.7],
    [-16.6, 3.7],
    [7.8, -9.0],
    [19.9, 3.8],
    [-7.5, 13.0],
    [13.8, 13.0],
    [-24.7, -17.6],
  ]) {
    b.pipe([x, 0, z], [x, 3.65, z], 0.089, "#72778a", false, 0.068);
    b.pipe([x, 3.58, z], [x + 0.66, 3.88, z], 0.069, "#9194a2");
    b.box(x + 0.86, 3.88, z, 0.68, 0.15, 0.3, "#a1a2ac");
    b.box(x + 0.86, 3.8, z, 0.57, 0.045, 0.24, "#ffe5bc", true);
  }
  for (const [x, z] of [
    [-32, 3],
    [-18, -9],
    [12, -18],
    [17.8, 0.6],
    [-3, 14],
  ]) {
    b.box(x, 0.43, z, 1.8, 0.12, 0.46, "#9c767d");
    b.box(x, 0.73, z - 0.23, 1.8, 0.3, 0.08, "#997881");
    for (const side of [-1, 1]) b.box(x + side * 0.63, 0.21, z, 0.1, 0.4, 0.36, "#64667c");
  }
  for (let z = -24; z < 4; z += 4.1) {
    b.box(shore + 0.43, -0.29, z, 0.43, 1.05, 0.43, "#725f6b");
    b.box(shore + 0.43, 0.2, z, 0.51, 0.16, 0.51, "#a29791");
    b.add(
      new THREE.TorusGeometry(0.255, 0.08, 5, 13).rotateY(Math.PI / 2).translate(shore + 0.54, -0.045, z + 0.66),
      "#41455a",
    );
  }
  for (let x = 22.35; x < 35; x += 3.25) {
    b.box(x, -0.25, quay - 0.38, 0.44, 0.99, 0.45, "#756770");
    b.box(x, 0.23, quay - 0.38, 0.53, 0.17, 0.54, "#b0a49b");
  }
  // Soft-edged moored launches give the basin scale. Keels sit just below the quay.
  for (const [x, z, angle] of [
    [24.7, -10.1, 0.07],
    [29.8, 0.0, -0.11],
    [32.9, -17.0, 0.15],
  ]) {
    b.add(new THREE.SphereGeometry(1, 14, 7).scale(0.91, 0.42, 2.13).rotateY(angle).translate(x, -0.12, z), "#d5b5ac");
    b.box(x, 0.18, z + 0.12, 1.31, 0.17, 2.4, "#495a72");
    b.box(x, 0.44, z + 0.18, 1.13, 0.46, 1.01, "#9c9da5");
    b.box(x, 0.52, z + 0.7, 0.92, 0.23, 0.025, "#668b9d", true);
    b.box(x, 0.7, z + 0.18, 1.29, 0.08, 1.15, "#d0c3b7");
    b.box(x - 0.58, 0.27, z + 0.9, 0.08, 0.07, 0.14, rose, true);
  }
  return b.finish();
}
