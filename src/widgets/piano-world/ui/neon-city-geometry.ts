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
    const g = new THREE.CylinderGeometry(endRadius, radius, span.length(), radius > .075 ? 16 : 9);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, span.clone().normalize()));
    g.translate(start.x + span.x / 2, start.y + span.y / 2, start.z + span.z / 2);
    this.add(g, color, glow);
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

/** Keep shop footprints and signs visible while the authored model loads. */
export function shopGeometry({ w, d, h, kind }: NeonShop) {
  const b = new Block();
  b.box(0, h / 2, 0, w, h, d, "#40556a");
  b.box(0, 2.3, d / 2 + 0.2, w + 0.18, 0.22, 0.85, ink);
  b.box(0, 2.31, d / 2 + 0.64, w - 0.08, 0.05, 0.04, kind === "noodles" ? amber : teal, true);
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
      new THREE.TorusGeometry(0.255, 0.08, 8, 24).rotateY(Math.PI / 2).translate(shore + 0.54, -0.045, z + 0.66),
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
    b.add(new THREE.SphereGeometry(1, 24, 12).scale(0.91, 0.42, 2.13).rotateY(angle).translate(x, -0.12, z), "#d5b5ac");
    b.box(x, 0.18, z + 0.12, 1.31, 0.17, 2.4, "#495a72");
    b.box(x, 0.44, z + 0.18, 1.13, 0.46, 1.01, "#9c9da5");
    b.box(x, 0.52, z + 0.7, 0.92, 0.23, 0.025, "#668b9d", true);
    b.box(x, 0.7, z + 0.18, 1.29, 0.08, 1.15, "#d0c3b7");
    b.box(x - 0.58, 0.27, z + 0.9, 0.08, 0.07, 0.14, rose, true);
  }
  return b.finish();
}
