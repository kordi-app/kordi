import * as THREE from "three";
import { SUMMIT, type Deck } from "../../engine/falls-trail";
import {
  BANK,
  FOREST_RAILS,
  FOREST_STEPS,
  LANDING,
  SUMMIT_RAILS,
  TERRACES,
} from "../../engine/summit";
import { SPRING, SPRING_STONES } from "../../engine/summit-water";
import { hash, paint } from "./shared";
import { boards, Joinery } from "./trail-mesh";

const GILT = "#ffe09b",
  TEAL = "#22665d",
  WOOD = "#61372a";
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
  for (const { i, a, x: u, z: v, size, h } of SPRING_STONES) {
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
  boards(b, LANDING);
  struts(b, LANDING);
  rails(b, SUMMIT_RAILS);
  b.lamp(-90.86, SUMMIT, -47.66);
  b.lamp(-88.12, SUMMIT, -44.8);
  for (const u of [-90.68, -85.64]) b.trestle(u, -47.37, SUMMIT, 0);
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
  rails(b, FOREST_RAILS);
  for (const landing of TERRACES) {
    boards(b, landing);
    struts(b, landing);
  }
  b.lamp(-72.25, 3.75, -32.21);
  b.lamp(-74.9, 0, -22);
  b.lamp(-72.1, 0, -22);
  return b.finish();
}
