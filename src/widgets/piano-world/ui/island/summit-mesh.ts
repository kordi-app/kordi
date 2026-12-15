import * as THREE from "three";
import { SUMMIT, type Deck } from "../../engine/falls-trail";
import {
  BANK,
  FOREST_RAILS,
  FOREST_STEPS,
  GATE,
  GROTTO,
  PETALS,
  PIANO,
  STAGE,
  SUMMIT_RAILS,
  TERRACES,
} from "../../engine/summit";
import { SPRING } from "../../engine/summit-water";
import { hash, paint } from "./shared";
import { boards, Joinery } from "./trail-mesh";

const BRASS = "#e7ac52",
  GILT = "#ffe09b",
  TEAL = "#22665d",
  WOOD = "#61372a",
  HAZEL = "#934936",
  NIGHT = "#382b36";
const jade = ["#517b58", "#6a995c", "#87ac68"];
const shale = ["#535b69", "#626f77", "#858b81", "#5d6c70"];
type Point = [number, number, number];

function rails(b: Joinery, spans: typeof SUMMIT_RAILS) {
  for (const [x, z, u, v, y] of spans) b.rail([x, y, z], [u, y, v], Math.ceil(Math.hypot(x - u, z - v) / 2.5));
}
function rock(b: Joinery, p: Point, scale: Point, color: string, angle = 0) {
  const stone = new THREE.DodecahedronGeometry(1, 0)
    .scale(...scale)
    .rotateY(angle)
    .translate(...p);
  b.parts.push(paint(stone, color));
}
function pine(b: Joinery, x: number, y: number, z: number, s: number) {
  b.turned([x, y + s, z], 0.11 * s, 0.21 * s, 2.35 * s, WOOD, 6);
  for (let j = 0; j < 4; j++)
    b.turned(
      [x, y + (1.15 + 0.56 * j) * s, z],
      0.035 * s,
      (1.21 - j * 0.21) * s,
      1.61 * s,
      ["#174c49", "#226257", "#357b63", "#519673"][j],
      7,
    );
}
function blossom(b: Joinery, x: number, y: number, z: number, scale: number, color: string) {
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3;
    const v = new THREE.OctahedronGeometry(1)
      .scale(0.14, 0.064, 0.065)
      .rotateZ(0.26)
      .translate(0.12, 0, 0)
      .rotateY(a)
      .scale(scale, scale, scale)
      .translate(x, y, z);
    b.parts.push(paint(v, color));
  }
  b.turned([x, y + 0.043 * scale, z], 0.064 * scale, 0.07 * scale, 0.063 * scale, GILT);
}

/** A shallow bowl between the pines. Its underside is high enough to walk
 * behind the cliff along the original beach. */
export function springBasin() {
  const b = new Joinery();
  const { x, z, level: y, rx, rz } = SPRING;
  const basin = new THREE.CylinderGeometry(1, 0.84, 1.64, 36).scale(rx + 0.38, 1, rz + 0.38).translate(x, y - 1.04, z);
  b.parts.push(paint(basin, "#516572"));
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14;
    if (Math.sin(a) > 0.78) continue;
    const u = x + (rx + 0.5) * Math.cos(a),
      v = z + (rz + 0.44) * Math.sin(a);
    const size = 0.85 + hash(i, 64) * 0.48;
    const h = (0.48 + 0.9 * hash(i, 57)) * (Math.sin(a) < 0 ? 1 : 0.65);
    rock(b, [u, y + h - 1.24, v], [size, 1.5, size], shale[i % 4], a);
    rock(b, [u, y + h - 0.1, v], [size * 0.89, 0.35, size * 0.89], jade[i % 3], a);
    if (i % 3 === 1) {
      for (let j = 0; j < 4; j++) {
        const dx = 0.19 * (j - 1.5),
          height = 0.48 + hash(i * j, 25) * 0.67;
        b.beam([u + dx, y + h, v], [u + dx * 1.69, y + h + height, v + 0.14], 0.048, 0.055, "#98bb65");
        b.turned([u + dx * 1.69, y + h + height, v + 0.14], 0.045, 0.056, 0.26, j === 1 ? GILT : "#bd7843", 5);
      }
    }
  }
  for (const [u, v, s] of [
    [-3.6, -3.2, 1.32],
    [-2.4, -4.1, 0.8],
    [3.25, -3.4, 1.2],
    [4, -2.45, 0.73],
  ])
    pine(b, x + u, y + 0.45, z + v, s);
  for (let j = 0; j < 12; j++) {
    const a = 2.67 + j * 0.3,
      r = 0.8 + 0.08 * hash(j, 55),
      u = x + Math.cos(a) * rx * r,
      v = z + Math.sin(a) * rz * r;
    b.turned([u, y + 0.025, v], 0.21 + (j % 3) * 0.053, 0.22, 0.027, jade[j % 3], 9);
    if (j % 3 === 0) blossom(b, u, y + 0.082, v, 0.94, "#f5bace");
  }
  boards(b, BANK);
  for (const u of [-80.45, -73.17]) {
    b.lamp(u, SUMMIT, -47.58);
    for (const v of [-47.2, -45.25]) b.trestle(u, v, SUMMIT, v < -46 ? 10 : 5);
  }
  for (const u of [-78.35, -76.8, -75.25]) {
    b.block([u, SUMMIT + 0.012, -46.56], [0.4, 0.022, 0.4], TEAL, Math.PI / 4);
    b.block([u, SUMMIT + 0.032, -46.56], [0.24, 0.023, 0.24], GILT, Math.PI / 4);
  }
  return b.finish();
}

function struts(b: Joinery, deck: Deck) {
  for (const dx of [-1, 1])
    for (const dz of [-1, 1]) {
      const x = deck.x + dx * (deck.w / 2 - 0.33),
        z = deck.z + dz * (deck.d / 2 - 0.33);
      b.trestle(x, z, deck.top, 0);
      b.beam([x, deck.top - 1.91, z], [x - dx * 1.21, deck.top - 0.29, z], 0.17, 0.21, WOOD);
    }
}

export function pianoCabinet() {
  const b = new Joinery();
  const { x, z } = PIANO,
    y = SUMMIT,
    back = z - 1.71;
  boards(b, STAGE);
  struts(b, STAGE);
  rails(b, SUMMIT_RAILS);
  b.block([x, y + 1.34, back], [8.76, 2.82, 0.72], WOOD);
  b.block([x, y + 0.037, z], [8.32, 0.072, 2.62], NIGHT);
  for (const h of [0.42, 0.6, 2.51, 2.76]) {
    b.block([x, y + h, back], [9.05, 0.125, 0.93], h === 2.51 ? HAZEL : WOOD);
    b.block([x, y + h + 0.05, back + 0.47], [9.09, 0.066, 0.066], BRASS);
  }
  for (const side of [-1, 1]) {
    const u = x + 4.12 * side;
    b.block([u, y + 1.56, back + 0.432], [0.25, 2.28, 0.18], HAZEL);
    b.block([u, y + 0.12, z], [0.24, 0.23, 2.59], WOOD);
    b.block([u, y + 0.245, z], [0.047, 0.022, 2.5], BRASS);
    b.turned([u, y + 2.98, back], 0.07, 0.23, 0.27, BRASS);
    const m = x + side * 3.24;
    b.block([m, y + 1.57, back + 0.37], [1.3, 1.52, 0.14], NIGHT);
    for (let j = -3; j <= 3; j++) {
      const h = 1.14 - 0.14 * Math.abs(j);
      b.turned([m + j * 0.162, y + 1.55, back + 0.46], 0.044, 0.044, h, j % 2 ? BRASS : GILT);
    }
    b.hoop([m, y + 1.56, back + 0.52], 0.61, 0.054, BRASS);
    b.lamp(x + side * 4.68, y, -47.37);
  }
  for (const j of [-1, 0, 1]) {
    b.block([x + j * 0.44, y + 0.065, z + 1.44], [0.23, 0.12, 0.47], BRASS);
  }
  for (const side of [-1, 1]) {
    const u = GATE.x + side * 1.31;
    b.turned([u, y + 0.53, GATE.z], 0.136, 0.185, 1.1, TEAL);
    b.turned([u, y + 1.15, GATE.z], 0.068, 0.19, 0.15, GILT);
  }
  return b.finish();
}

export function terraceGate() {
  const b = new Joinery();
  const { x, z } = GATE;
  for (const h of [0.24, 0.79]) b.block([x, SUMMIT + h, z], [2.65, 0.1, 0.13], BRASS);
  for (let i = -4; i <= 4; i++) b.block([x + 0.25 * i, SUMMIT + 0.5, z], [0.11, 0.74, 0.11], TEAL);
  b.hoop([x, SUMMIT + 0.59, z + 0.1], 0.35, 0.068, GILT);
  b.block([x, SUMMIT + 0.59, z + 0.1], [0.36, 0.36, 0.14], BRASS, 0);
  return b.finish();
}

export function forestWalk() {
  const b = new Joinery();
  for (const f of FOREST_STEPS) {
    const { x, z, dx, dz, top, steps } = f;
    const point = (u: number, v: number, h: number): Point => [x + dx * u + dz * v, top - u * 0.5 + h, z + dz * u - dx * v];
    for (const [j, step] of steps.entries()) {
      b.block([step.x, step.top - 0.14, step.z], [step.w - 0.012, 0.28, step.d - 0.012], j % 2 ? "#ad7047" : "#935537");
      b.block(point(0.5 * j + 0.456, 0, -0.04), dx ? [0.075, 0.05, 2.87] : [2.87, 0.05, 0.075], j % 4 === 0 ? GILT : "#e9aa6c");
    }
    for (const sign of [-1, 1]) {
      const v = sign * 1.38,
        n = steps.length * 0.5;
      b.rail(point(0, v, -0.11), point(n, v, -0.11), Math.ceil(n / 2.5));
      b.beam(point(0, v, -0.28), point(n, v, -0.28), 0.24, 0.23, TEAL);
      for (const u of [n * 0.22, n * 0.69]) {
        const [a, h, c] = point(u, v, -0.17);
        b.trestle(a, c, h, 0);
        if (h > 2.5) b.beam([a, h - 2.15, c], point(u + 1.24, v, -0.25), 0.21, 0.21, WOOD);
      }
    }
  }
  rails(b, FOREST_RAILS.slice(3));
  boards(b, TERRACES[1]);
  struts(b, TERRACES[1]);
  b.lamp(-72.25, 3.75, -32.21);
  b.lamp(-74.9, 0, -22);
  b.lamp(-72.1, 0, -22);
  return b.finish();
}

/** A recessed bed of luminous flowers in a shelf of layered rock. */
export function crystalGarden() {
  const b = new Joinery();
  const { x, z, top: y } = GROTTO;
  const d = TERRACES[0];
  boards(b, d);
  rails(b, FOREST_RAILS.slice(0, 3));
  for (const [dx, dz, s] of [
    [0.3, 0, 3],
    [-0.5, -1, 2.25],
    [2.37, -0.45, 2.7],
  ]) {
    rock(b, [x + dx, 3.8, z + dz], [s * 0.86, 6.5, s * 0.88], shale[0], s);
    rock(b, [x + dx, 7.7, z + dz], [s, 2.89, s * 0.84], shale[1], s * 0.7);
    rock(b, [x + dx, 9.48, z + dz], [s * 1.04, 0.66, s * 0.85], jade[1], s * 0.3);
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      h = 1.65 + (i % 4) * 1.96,
      u = x + 1.3 + Math.cos(a) * 1.97,
      v = z + Math.sin(a) * 1.28;
    rock(b, [u, h, v], [1.6, 1.55, 1.45], shale[i % 4], a);
    rock(b, [u, h + 0.91, v], [1.5, 0.43, 1.38], jade[i % 3], a);
    if (i % 2 === 0) pine(b, u, h + 1, v, 0.6);
  }
  for (let i = 0; i < 11; i++) {
    const a = 1.88 + i * 0.31,
      u = x + 0.21 + 2.87 * Math.cos(a),
      v = z + 2.15 * Math.sin(a);
    const h = 0.56 + hash(i, 91) * 2.37;
    rock(b, [u, y - 0.46, v], [1, 0.99, 1], shale[i % 4], a);
    b.turned([u, y + h * 0.5, v], 0.22, 0.4, h, i % 2 ? "#658b9d" : "#548e98", 5);
    b.turned([u, y + h + 0.28, v], 0.008, 0.225, 0.56, i % 2 ? "#a3fae3" : "#c9c2ff", 5);
    blossom(b, u, y + 0.24, v + 0.5, 1.4, "#ffdfa7");
  }
  for (const flower of PETALS) {
    const p: Point = [flower.x, flower.top - 0.06, flower.z];
    b.turned(p, 0.443, 0.46, 0.12, TEAL, 16);
    b.hoop([p[0], flower.top, p[2]], 0.428, 0.026, GILT, true);
    blossom(b, p[0], flower.top + 0.036, p[2], 1.42, flower.midi % 2 ? "#c3dcff" : "#ffc6e2");
  }
  return b.finish();
}
