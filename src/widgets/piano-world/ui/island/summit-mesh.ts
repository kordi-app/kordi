import { wornRock } from "../worn-rock";
import * as THREE from "three";
import { SUMMIT } from "../../engine/falls-trail";
import { BANK, SUMMIT_RAILS } from "../../engine/summit";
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
  const stone = wornRock(p[0] + p[2] * 3, Math.max(...scale) > 1 ? 12 : 7)
    .scale(...scale)
    .rotateY(angle)
    .translate(...p);
  b.parts.push(paint(stone, color));
}
function pine(b: Joinery, x: number, y: number, z: number, s: number) {
  b.turned([x, y + s, z], .11 * s, .21 * s, 2.35 * s, WOOD, 10);
  for (let j = 0; j < 4; j++) {
    const radius = (1.21 - j * .21) * s;
    const crown = new THREE.CylinderGeometry(.035 * s, radius, 1.61 * s, 16, 3);
    const pos = crown.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getZ(i);
      const a = Math.atan2(u, v);
      const t = Math.hypot(u, v) / radius;
      const spread = 1 + .12 * Math.cos(5 * a + x + j) + .06 * Math.sin(7 * a + z);
      pos.setXYZ(i, u * spread, pos.getY(i) + radius * t * (.2 * (t - 1) + .12 * Math.sin(6 * a + j)), v * spread);
    }
    crown.computeVertexNormals();
    b.parts.push(paint(crown.translate(x, y + (1.15 + .56 * j) * s, z), ["#174c49", "#226257", "#357b63", "#519673"][j]));
  }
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
  rails(b, SUMMIT_RAILS);
  b.lamp(-90.86, SUMMIT, -47.66);
  b.lamp(-90.86, SUMMIT, -44.8);
  for (const u of [-90.68, -85.64]) for (const v of [-47.37, -45.13]) b.trestle(u, v, SUMMIT, 0);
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
