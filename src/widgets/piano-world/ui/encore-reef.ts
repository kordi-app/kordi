import { wornRock } from "./worn-rock";
import * as THREE from "three";
import { mergeParts, paint } from "./island/shared";

// A fan of coral, sea grass and pearl anemones. Two silhouettes share the same base.
export function reefGeometry(coral: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  function pebble(x: number, y: number, z: number, size: number, color: string, height = size) {
    const stone = (size > .4 ? wornRock(x * 23, 12) : new THREE.SphereGeometry(1, 9, 6)).scale(size, height, size * .88);
    parts.push(paint(stone.translate(x, y, z), color));
  }
  pebble(0, .03, 0, 1.12, "#14466a", .22);
  pebble(-.4, .12, 0, .58, "#265881", .39);
  pebble(.54, .14, -.12, .49, "#356193", .35);
  for (let i = 0; i < 12; i++) {
    const length = (coral ? .34 : .65) + .27 * (1 + Math.sin(i * 5.2));
    const blade = new THREE.SphereGeometry(1, 7, 8).scale(.115, length * .65, .055);
    const pos = blade.getAttribute("position");
    for (let j = 0; j < pos.count; j++) {
      const t = pos.getY(j) / length + .65;
      pos.setZ(j, pos.getZ(j) + .14 * t * Math.sin(3.1 * t + i));
      pos.setX(j, pos.getX(j) + .13 * t * t * Math.cos(i * 7));
    }
    blade.computeVertexNormals();
    blade.translate(0, length * .46, 0).rotateZ(.83 * Math.cos(i * 2.5)).rotateY(i * 2.4);
    blade.translate((i % 2 ? 1 : -1) * (coral ? .68 : .32), .25, -.27);
    parts.push(paint(blade, ["#00bbac", "#1e888f", "#59ead5"][i % 3]));
  }

  function branch(x: number, y: number, z: number, tilt: number, length: number, depth: number) {
    const r = .048 + .026 * depth;
    const color = ["#ff9974", "#ff6685", "#ec4d71"][depth];
    const stem = new THREE.CylinderGeometry(r, r * 1.28, length, 8);
    stem.translate(0, length / 2, 0).rotateZ(-tilt).translate(x, y, z);
    parts.push(paint(stem, color));
    const tipX = x + length * Math.sin(tilt), tipY = y + length * Math.cos(tilt);
    pebble(tipX, tipY, z, r * 1.2, depth ? color : "#ffbf84");
    if (depth) {
      branch(tipX, tipY, z, tilt * .55 - .68, length * .72, depth - 1);
      branch(tipX, tipY, z, tilt * .55 + .57, length * .88, depth - 1);
    }
  }
  if (coral) {
    branch(-.16, .32, 0, -.27, .52, 2);
    branch(.18, .27, .08, .52, .39, 1);
  }
  for (let i = 0; i < 6; i++) {
    const x = .38 * Math.cos(i * 4) + .24, z = .37 + .19 * Math.sin(i * 4);
    const y = (.24 + .15 * Math.cos(i * 5)) * (coral ? .86 : 1.6);
    pebble(x, .16, z, .17, i % 2 ? "#9360cc" : "#478edd", y);
    pebble(x, .16 + y, z, .096, "#fff2be");
  }
  return mergeParts(parts);
}

// Keep these below the sightline on the camera side and clear of course bounds.
export const reefs = [
  [-10.15, 6.95, 1.22, .48], [-8.56, 7.22, .59, -.5], [-2.46, 6.43, .77, -.54],
  [-1.31, 6.85, 1.16, .29], [-13.1, -6.2, 1.12, .5], [-11.5, -7, .8, -.38],
  [3.5, -12.7, 1.05, .72], [7.8, -8.6, 1.5, -.3], [11.7, -6.45, 1.06, .1],
];
