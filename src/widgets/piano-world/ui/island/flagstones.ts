import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { hash, PATHS, TOWER } from "../../engine/island";

/** The same layout drives both the stain in the dirt and the bevel sitting over it. */
export function pathStones(pathIndex: number) {
  const path = PATHS[pathIndex];
  const along = path.w > path.d;
  const length = along ? path.w : path.d;
  const across = along ? path.d : path.w;
  const stones = [];
  let t = -length / 2 + .35;
  for (let k = pathIndex * 1000; t < length / 2 - .9; k++) {
    const run = .95 + hash(k, 433) * .75;
    const split = (hash(k, 434) - .5) * .5;
    const lanes = [[-across / 2 + .16, split - .07], [split + .07, across / 2 - .16]];
    for (const [lane, [s0, s1]] of lanes.entries()) {
      const seed = k * 2 + lane;
      if (hash(seed, 435) < .08) continue;
      const centre = t + run / 2, offset = (s0 + s1) / 2;
      const x = path.x + (along ? centre : offset), z = path.z + (along ? offset : centre);
      const w = (along ? run : s1 - s0) - .06, d = (along ? s1 - s0 : run) - .06;
      // Only one course at a junction. The plaza and tower have their own paving.
      if (Math.abs(x) < 33.2 + w / 2 && z + d / 2 > -8.2 && z - d / 2 < 14.2) continue;
      if (Math.hypot(x - TOWER.x, z - TOWER.z) < 9) continue;
      if (PATHS.some((p, i) => i < pathIndex && Math.abs(x - p.x) < (w + p.w) / 2 && Math.abs(z - p.z) < (d + p.d) / 2)) continue;
      stones.push({ x, z, w, d, seed, angle: (hash(seed, 437) - .5) * .12 });
    }
    t += run + .1;
  }
  return stones;
}

/** Chipped corners and a narrow light-catching lip, all paths in one opaque draw. */
export function flagstones() {
  const positions: number[] = [], colours: number[] = [], indices: number[] = [];
  const limestone = new Color("#d9cfba");
  for (const i of PATHS.keys()) {
    for (const { x, z, w, d, seed, angle } of pathStones(i)) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const centre = positions.length / 3;
      const tint = .81 + hash(seed, 436) * .25;
      const point = (u: number, h: number, v: number, light: number) => {
        positions.push(x + u * c - v * s, h, z + u * s + v * c);
        colours.push(limestone.r * tint * light, limestone.g * tint * light, limestone.b * tint * light);
      };
      point(0, .026, 0, 1);
      for (let j = 0; j < 8; j++) {
        const sx = j >= 1 && j <= 4 ? 1 : -1, sz = j >= 3 && j <= 6 ? 1 : -1;
        const nick = .07 + .115 * hash(seed, 441 + j);
        const across = j % 4 < 2;
        const u = w / 2 - (across ? nick : 0);
        const v = d / 2 - (across ? 0 : nick);
        point(sx * (u - .045), .022, sz * (v - .045), .90 + hash(seed, 451 + j) * .17);
        point(sx * u, -.013, sz * v, .58);
        const a = centre + 1 + j * 2, b = centre + 1 + (j + 1) % 8 * 2;
        indices.push(centre, b, a, a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
