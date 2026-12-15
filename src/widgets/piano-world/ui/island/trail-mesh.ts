import * as THREE from "three";
import {
  CHIMES,
  CROSSING_Z,
  FLIGHTS,
  LANDINGS,
  LIFT,
  LOOKOUT,
  RAIL_OFFSET,
  SUMMIT,
  TURN_RAILS,
  CREST_RAILS,
  type Deck,
} from "../../engine/falls-trail";
import { hash, mergeParts, paint } from "./shared";

const BEAM = "#553631",
  SHADE = "#392e36",
  GOLD = "#e8aa4e",
  CAP = "#ffdf8d";
const JADE = "#287e78",
  DARK = "#174f55",
  SLATE = "#53606a";
const CEDAR = ["#a76340", "#b7774d", "#bc8156", "#a96c47"];
const STONE = ["#a2a094", "#ada999", "#99998f", "#bbb7a6"];
const UP = new THREE.Vector3(0, 1, 0);
type Point = [number, number, number];

/** Bake in world space, one indexed buffer per section. */
export class Joinery {
  parts: THREE.BufferGeometry[] = [];

  block(p: Point, size: Point, color: string, yaw = 0) {
    this.parts.push(paint(new THREE.BoxGeometry(...size).rotateY(yaw).translate(...p), color));
  }
  turned(p: Point, top: number, bottom: number, h: number, color: string, n = 8) {
    this.parts.push(paint(new THREE.CylinderGeometry(top, bottom, h, n).translate(...p), color));
  }
  beam(a: Point, b: Point, w: number, depth: number, color: string) {
    const v = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mid = new THREE.Vector3(...a).addScaledVector(v, 0.5);
    const bar = new THREE.BoxGeometry(w, v.length(), depth);
    bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, v.normalize()));
    this.parts.push(paint(bar.translate(mid.x, mid.y, mid.z), color));
  }
  hoop(p: Point, r: number, tube: number, color: string, flat = false) {
    const ring = new THREE.TorusGeometry(r, tube, 5, 32);
    if (flat) ring.rotateX(-Math.PI / 2);
    this.parts.push(paint(ring.translate(...p), color));
  }
  // Dark joinery, brass ferrules and a pair of bound guide ropes.
  rail(a: Point, b: Point, count: number) {
    for (let i = 0; i <= count; i++) {
      const [x, y, z] = a.map((v, j) => v + ((b[j] - v) * i) / count);
      this.block([x, y + 0.38, z], [0.13, 1.14, 0.13], BEAM);
      this.block([x, y + 0.83, z], [0.16, 0.105, 0.16], GOLD);
      this.turned([x, y + 0.99, z], 0.035, 0.139, 0.16, JADE, 4);
    }
    for (const h of [0.41, 0.78]) {
      this.beam([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.055, 0.055, h > 0.5 ? GOLD : "#ae8456");
    }
  }
  lamp(x: number, y: number, z: number) {
    this.turned([x, y + 0.58, z], 0.085, 0.115, 1.4, DARK);
    this.turned([x, y + 0.14, z], 0.15, 0.21, 0.28, GOLD);
    this.turned([x, y + 1.21, z], 0.24, 0.13, 0.13, GOLD);
    this.turned([x, y + 1.49, z], 0.175, 0.2, 0.48, "#fff0ae");
    this.turned([x, y + 1.73, z], 0.24, 0.32, 0.08, GOLD);
    this.turned([x, y + 1.88, z], 0.05, 0.34, 0.27, JADE);
    this.turned([x, y + 2.07, z], 0.02, 0.07, 0.14, CAP);
  }
  // Braced trestles under the walk. Short upper legs disappear into the ridge.
  trestle(x: number, z: number, top: number, floor: number) {
    if (top < floor + 0.5) return;
    this.block([x, (floor + top) / 2 - 0.16, z], [0.27, top - floor - 0.04, 0.27], BEAM);
    this.turned([x, floor + 0.21, z], 0.32, 0.43, 0.48, SLATE);
    this.block([x, top - 0.5, z], [0.36, 0.16, 0.36], GOLD);
  }
  finish() {
    return mergeParts(this.parts);
  }
}

export function trailFlight(index: number) {
  const f = FLIGHTS[index];
  const { x, z, dx, dz, length, top, steps } = f;
  const b = new Joinery();
  const point = (travel: number, side: number, y: number): Point => [x + dx * travel + dz * side, y, z + dz * travel - dx * side];
  const stone = index === 0;
  steps.forEach((s, i) => {
    const h = stone ? s.top + 0.06 : 0.31;
    b.block([s.x, s.top - h / 2, s.z], [s.w - 0.01, h, s.d - 0.01], stone ? STONE[i % 4] : CEDAR[i % 4]);
    b.block(
      point(0.5 * i + 0.033, 0, s.top - 0.031),
      dx ? [0.065, 0.066, 2.96] : [2.96, 0.066, 0.065],
      i % 4 === 0 ? CAP : stone ? "#cebe9e" : "#dbaa73",
    );
  });
  const high = f.landing.top;
  for (const sign of [-1, 1]) {
    const side = sign * RAIL_OFFSET;
    b.beam(point(0, side, top - 0.11), point(length, side, high - 0.11), dx ? 0.27 : 0.22, dx ? 0.22 : 0.27, stone ? SLATE : BEAM);
    b.rail(point(0.06, side, top + 0.15), point(length - 0.06, side, high + 0.12), Math.ceil(length / 2.5));
    if (index === 3) {
      // Anchor into the rock face, away from the path behind the cliffs.
      for (const t of [0.44, 0.9]) {
        const [u, y, v] = point(length * t, side, top + (high - top) * t);
        b.beam([u, 8.6, -52.6], [u, y - 0.25, v], 0.29, 0.29, BEAM);
      }
    } else if (!stone) {
      for (const t of length > 8 ? [0.27, 0.73] : [0.5]) {
        const [u, y, v] = point(length * t, side, top + (high - top) * t);
        b.trestle(u, v, y, 0);
        for (const a of [-1, 1]) b.beam([u, y - 1.55, v], point(length * t + a * 1.09, side, y - 0.34 + a * 0.54), 0.17, 0.17, BEAM);
      }
    }
  }
  return b.finish();
}

export function boards(b: Joinery, { x, z, w, d, top }: Deck) {
  const count = Math.round(w / 0.48);
  b.block([x, top - 0.23, z], [w, 0.32, d], BEAM);
  for (let i = 0; i < count; i++)
    b.block([x - w / 2 + ((i + 0.5) * w) / count, top - 0.068, z], [w / count - 0.015, 0.135, d - 0.04], CEDAR[i % 4]);
  for (const sign of [-1, 1]) {
    b.block([x, top - 0.15, z + (sign * d) / 2], [w, 0.27, 0.088], DARK);
    b.block([x, top - 0.07, z + (sign * d) / 2], [w, 0.055, 0.099], GOLD);
  }
}

/** The east turnouts and the little wind harp over the pool. */
export function trailLandings() {
  const b = new Joinery();
  for (const deck of LANDINGS.slice(0, 5)) {
    boards(b, deck);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        const x = deck.x + s * (deck.w / 2 - 0.31),
          z = deck.z + t * (deck.d / 2 - 0.31);
        if (deck.top === SUMMIT) {
          b.beam([x, 9, -52.55], [x, deck.top - 0.26, z], 0.32, 0.32, BEAM);
          continue;
        }
        b.trestle(x, z, deck.top, 0);
        if (deck.top > 4) b.beam([x, deck.top - 1.85, z], [x - s * 1.12, deck.top - 0.38, z], 0.2, 0.2, BEAM);
      }
  }
  for (const rail of TURN_RAILS) b.rail(...rail);
  for (const [x, z, y] of [
    [-50.37, -35, 0.16],
    [-47.63, -35, 0.16],
    [-47.63, -43.67, 3],
    [-37.85, -41.35, 6.5],
    [-37.85, -56.1, 11.75],
  ])
    b.lamp(x, y, z);
  for (let j = 0; j < 8; j++) {
    const x = -49 + (j % 2 ? 0.48 : -0.48);
    b.turned([x, 0.015, -34.55 + j * 0.33], 0.43, 0.45, 0.065, STONE[j % 4], 7);
  }
  // A smaller echo of the playing harp, visible from the foot of the stair.
  windBells(b, LOOKOUT.x, 3, -43.72);
  const { x, z, top, radius } = LOOKOUT;
  b.turned([x, top - 0.05, z], radius, radius + 0.03, 0.1, DARK, 24);
  b.hoop([x, top, z], radius - 0.072, 0.033, GOLD, true);
  b.block([x, top, z], [0.55, 0.03, 0.55], CAP, Math.PI / 4);
  b.block([x, top + 0.017, z], [0.29, 0.02, 0.29], JADE, Math.PI / 4);
  return b.finish();
}

function windBells(b: Joinery, x: number, y: number, z: number) {
  for (const side of [-1, 1]) {
    const u = x + side * 1.17;
    b.block([u, y + 1.49, z], [0.17, 3, 0.2], BEAM);
    for (const h of [0.22, 2.73]) b.block([u, y + h, z], [0.26, 0.19, 0.28], GOLD);
    b.beam([u, y + 2.12, z], [x + side * 0.51, y + 2.96, z], 0.12, 0.14, DARK);
    b.beam([x, y + 3.32, z], [x + side * 1.67, y + 2.97, z], 0.26, 0.86, JADE);
    b.beam([x, y + 3.4, z + 0.45], [x + side * 1.71, y + 3.05, z + 0.45], 0.074, 0.075, GOLD);
  }
  b.block([x, y + 2.95, z], [3.2, 0.13, 0.36], DARK);
  b.hoop([x, y + 3.58, z], 0.32, 0.046, GOLD);
  for (let i = -3; i <= 3; i++) {
    const u = x + i * 0.237;
    const h = 1.18 - 0.16 * Math.abs(i);
    b.turned([u, y + 2.7, z], 0.014, 0.014, 0.51, SHADE, 5);
    b.turned([u, y + 2.57 - h / 2, z], 0.057, 0.069, h, i % 2 === 0 ? CAP : GOLD);
    b.turned([u, y + 2.55 - h, z], 0.08, 0.045, 0.095, DARK);
  }
}

export function springBridge() {
  const b = new Joinery();
  for (const deck of LANDINGS.slice(5)) boards(b, deck);
  for (const rail of CREST_RAILS) b.rail(...rail);
  for (const x of [-55.82, -65.84]) for (const sign of [-1, 1]) b.lamp(x, SUMMIT, CROSSING_Z + 1.08 * sign);
  windBells(b, -70, SUMMIT, -47.55);
  for (const sign of [-1, 1]) {
    let px = -56,
      py = SUMMIT;
    const z = CROSSING_Z + 1.21 * sign;
    for (const [i, key] of CHIMES.entries()) {
      const x = key.x - key.w / 2,
        y = (key.top + (CHIMES[i + 1]?.top ?? SUMMIT)) / 2;
      b.beam([px, py - 0.25, z], [x, y - 0.25, z], 0.32, 0.19, DARK);
      b.beam([px, py + 0.78, z], [x, y + 0.78, z], 0.087, 0.07, GOLD);
      b.beam([px, py + 0.48, z], [x, y + 0.48, z], 0.05, 0.05, BEAM);
      b.block([x, y + 0.24, z], [0.107, 1.31, 0.107], BEAM);
      b.turned([x, y + 0.94, z], 0.016, 0.106, 0.19, CAP, 6);
      px = x;
      py = y;
    }
  }
  for (const key of CHIMES) {
    b.block([key.x, key.top - 0.23, key.z], [key.w - 0.012, 0.24, key.d], BEAM);
    for (const s of [-1, 1]) b.block([key.x, key.top - 0.07, key.z + s * 0.96], [key.w - 0.076, 0.15, 0.097], GOLD);
  }
  for (const x of [-65.7, -67.5, -48, -53, -55.48]) b.trestle(x, CROSSING_Z, SUMMIT, 11);
  for (const x of [-65.7, -68.25, -71.35]) {
    b.trestle(x, -47.45, SUMMIT, 10);
    b.beam([x, 9, -47.7], [x, SUMMIT - 0.25, -44.86], 0.34, 0.34, BEAM);
    b.beam([x, 12, -47.6], [x, SUMMIT - 0.28, -44.86], 0.23, 0.23, GOLD);
  }
  return b.finish();
}

/** The fixed floor switches use a brass chevron pointing toward the other stop. */
export function liftButton(upper: boolean) {
  const b = new Joinery();
  const r = upper ? LIFT.padRadius : LIFT.radius;
  b.turned([0, -0.1, 0], r, r + 0.025, 0.2, SLATE, 32);
  b.turned([0, -0.015, 0], r * 0.8, r * 0.82, 0.05, DARK, 32);
  b.hoop([0, 0, 0], r * 0.8, 0.028, GOLD, true);
  const sign = upper ? 1 : -1;
  for (const side of [-1, 1]) {
    b.beam([0, .016, .21 * r * sign], [side * r * .4, .016, -.12 * r * sign], .11, .11, CAP);
  }
  return b.finish();
}

export function liftRing() {
  const b = new Joinery();
  const r = LIFT.radius;
  b.turned([0, -0.14, 0], r, r - 0.14, 0.28, DARK, 32);
  for (const radius of [r - 0.025, r - 0.28, 0.64]) b.hoop([0, -0.023, 0], radius, 0.041, GOLD, true);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = Math.cos(a),
      z = Math.sin(a);
    b.block([x * 1.11, -0.013, z * 1.11], [0.32, 0.046, 0.1], i % 3 === 0 ? CAP : JADE, -a);
  }
  b.turned([0, -0.02, 0], 0.44, 0.44, 0.055, JADE, 12);
  b.block([0, 0.008, 0], [0.41, 0.028, 0.41], CAP, Math.PI / 4);
  return b.finish();
}

/** Small brass hoops and staggered chimes make a continuous rising trail. */
export function liftSparkles() {
  const b = new Joinery();
  for (let i = 0; i < 36; i++) {
    const a = i * 2.4,
      r = 1.34 + hash(i, 23) * 0.32;
    const y = hash(i, 31) * (SUMMIT - LIFT.low - 0.56) + 0.28;
    const size = 0.043 + hash(i, 15) * 0.055;
    b.block([Math.cos(a) * r, y, Math.sin(a) * r], [size, size * 1.96, size], i % 3 ? CAP : "#86f5e8", a);
  }
  return b.finish();
}
