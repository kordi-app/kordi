import * as THREE from "three";
import { HALL_AQUARIUM } from "../../engine/hall-aquarium";
import { AQUARIUM_SWIM_BOUNDS } from "../../engine/aquarium-swim";
import { hash, mergeParts, paint } from "../island/shared";
import { Joinery } from "../island/trail-mesh";

const { width, depth } = HALL_AQUARIUM;
const IRON = "#174449", JADE = "#287373", GOLD = "#eabb69", BRONZE = "#9f623b";
export const HABITATS = [
  { site: "stream", x: -2.27, sand: "#c1b584", water: "#57c9ad", stone: "#6c9584", weed: "#8cbe52" },
  { site: "front", x: 0, sand: "#f2ce96", water: "#52cfd5", stone: "#b07a61", weed: "#fc8763" },
  { site: "north", x: 2.27, sand: "#aebfc8", water: "#62a9dc", stone: "#597c97", weed: "#9983d4" },
] as const;

type Point = [number, number, number];

// A shallow barrel roof in glazed copper panels. The ribs follow the same arc.
export function aquariumCabinet() {
  const b = new Joinery();
  b.block([0, .055, 0], [width + .22, .11, depth + .28], "#90785d");
  b.block([0, .32, 0], [width, .46, depth + .1], IRON);
  b.block([0, .12, 0], [width + .08, .04, depth + .18], BRONZE);
  b.block([0, .52, 0], [width + .1, .09, depth + .15], GOLD);
  b.block([0, .59, 0], [width + .06, .10, depth + .14], JADE);
  // The front ledge supports the player's crafted miniatures.
  b.block([0, .405, 1], [width, .07, .31], "#ab7641");
  b.block([0, .434, 1.15], [width, .035, .025], GOLD);
  for (const side of [-1, 1]) {
    for (const { x } of HABITATS) {
      for (const offset of [-.54, .54]) {
        const dx = x + offset;
        b.block([dx, .29, side * .94], [1.03, .24, .045], JADE);
        b.block([dx, .29, side * .97], [.92, .16, .025], "#236061");
        b.parts.push(paint(new THREE.BoxGeometry(.095, .095, .036).rotateZ(Math.PI / 4)
          .translate(dx, .29, side * .995), GOLD));
      }
    }
    for (const dx of [-3.405, -1.135, 1.135, 3.405]) {
      const z = side * .86;
      b.turned([dx, 1.43, z], .067, .084, 1.68, IRON);
      for (const y of [.69, 2.12]) {
        b.turned([dx, y, z], .117, .117, .15, JADE);
        b.turned([dx, y + .08, z], .12, .12, .04, GOLD);
      }
      for (const sign of [-1, 1]) {
        if (Math.abs(dx + sign * .24) < width / 2) {
          b.beam([dx, 1.94, z], [dx + sign * .26, 2.2, z], .044, .048, GOLD);
        }
      }
    }
    b.block([0, 2.17, side * .91], [width + .08, .095, .16], IRON);
    b.block([0, 2.235, side * .965], [width + .14, .045, .095], GOLD);
  }
  // A dark soffit closes the roof above the glass.
  b.block([0, 2.23, 0], [width, .07, 1.94], IRON);
  const arch = (x: number, i: number): Point => {
    const t = i / 4 - 1;
    return [x, 2.27 + .33 * (1 - t * t), t];
  };
  for (let i = 0; i < 8; i++) {
    const [, y, z] = arch(0, i), [, nextY, nextZ] = arch(0, i + 1);
    b.parts.push(paint(new THREE.BoxGeometry(width, .052, Math.hypot(nextY - y, nextZ - z) + .01)
      .rotateX(-Math.atan2(nextY - y, nextZ - z)).translate(0, (y + nextY) / 2, (z + nextZ) / 2),
    ["#247274", "#2d8988", "#39958b", "#53aa97"][Math.min(i, 7 - i)]));
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * (width - .06) / 12;
    const rib = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => new THREE.Vector3(...arch(x, k))));
    b.parts.push(paint(new THREE.TubeGeometry(rib, 8, Math.abs(i) % 4 === 2 ? .055 : .04, 5),
      i % 2 ? "#246460" : GOLD));
  }
  for (const side of [-1, 1]) {
    const x = side * width / 2;
    b.parts.push(paint(new THREE.CircleGeometry(1, 16, 0, Math.PI)
      .scale(.99, .34, 1).rotateY(side * Math.PI / 2).translate(x, 2.26, 0), JADE));
    b.turned([x, 2.61, 0], .09, .13, .11, BRONZE);
    b.turned([x, 2.75, 0], 0, .09, .18, GOLD);
  }
  b.block([0, 2.615, 0], [width, .065, .088], GOLD);
  return b.finish();
}

/** Thin, curled leaves with dark roots. Keep the central channel open for swimming. */
function frond(height: number, bend: number, color: string) {
  const g = paint(new THREE.PlaneGeometry(1, 1, 1, 5), color);
  const { position, color: tint } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = position.getY(i) + .5;
    const w = .018 + .115 * Math.sin(Math.PI * t);
    const light = .34 + t * .94;
    position.setXYZ(i, position.getX(i) * w + bend * t + .048 * Math.sin(6 * t), height * t, .06 * Math.sin(t * 4));
    tint.setXYZ(i, tint.getX(i) * light, tint.getY(i) * light, tint.getZ(i) * light);
  }
  g.computeVertexNormals();
  return g;
}

export function aquariumBeds() {
  const b = new Joinery();
  HABITATS.forEach(({ x, stone, sand, weed, site }, k) => {
    b.block([x, .672, 0], [2.23, .13, 1.69], sand);
    // A pale waterline and a trail of bubbles along the rear pane.
    b.block([x, AQUARIUM_SWIM_BOUNDS.surface, .859], [2.16, .018, .01], "#ddffff");
    for (let i = 0; i < 7; i++) {
      const r = .018 + hash(i, k) * .024;
      b.parts.push(paint(new THREE.SphereGeometry(r, 6, 4)
        .translate(x + .71 + .12 * Math.sin(i + k), 1.05 + i * .152, -.79), "#b7f6ed"));
    }
    for (let i = 0; i < 22; i++) {
      const r = .034 + .068 * hash(i, k + 61);
      b.parts.push(paint(new THREE.SphereGeometry(r, 6, 3).scale(1, .45, .72)
        .translate(x + 1.01 * (hash(i, k + 21) * 2 - 1), .729, hash(i, k + 83) * 1.43 - .73),
      i % 3 ? stone : "#fff0d0"));
    }
    for (const side of [-1, 1]) {
      const big = side === (k % 2 ? -1 : 1);
      for (let i = 0; i < 3; i++) {
        const r = (big ? .29 : .23) - i * .053;
        b.parts.push(paint(new THREE.SphereGeometry(1, 7, 4).scale(r, r * (k === 2 ? 1.21 : .69), r * .88)
          .rotateZ(.25 * side).translate(x + side * (.76 - .24 * i), .77, -.5 + .18 * i), i === 1 ? "#7bb4aa" : stone));
      }
      for (let i = -2; i <= 2; i++) {
        const height = (big ? 1.1 : .81) * (1 - Math.abs(i) * .14);
        const leaf = frond(height, i * .125, i % 2 ? weed : site === "stream" ? "#348967" : "#239a93");
        b.parts.push(leaf.translate(x + side * .69, .73, -.77 + .025 * (i + 2)));
      }
    }
    if (site === "front") {
      const branch = (a: Point, end: Point) => b.beam(a, end, .059, .062, "#f27c5a");
      branch([-.1, .73, -.61], [.05, 1.39, -.68]);
      for (let i = 0; i < 4; i++) {
        const dx = (i % 2 ? 1 : -1) * (.31 - i * .035);
        const tip: Point = [dx, 1.04 + i * .099, -.66];
        branch([-.06 + i * .03, .9 + i * .105, -.65], tip);
        branch(tip, [dx, tip[1] + .12, -.66]);
      }
    }
  });
  return b.finish();
}

/** Tint each tank and keep the view through both sides of the case. */
export function aquariumGlass() {
  const panes: THREE.BufferGeometry[] = [];
  for (const { x, water } of HABITATS) {
    for (const side of [-1, 1]) {
      panes.push(paint(new THREE.PlaneGeometry(2.27, 1.53).translate(x, 1.375, side * .854), water));
      panes.push(paint(new THREE.PlaneGeometry(1.7, 1.53).rotateY(Math.PI / 2)
        .translate(x + side * 1.08, 1.375, 0), water));
    }
    panes.push(paint(new THREE.PlaneGeometry(2.16, 1.7).rotateX(-Math.PI / 2)
      .translate(x, AQUARIUM_SWIM_BOUNDS.surface, 0), water));
  }
  return mergeParts(panes);
}
