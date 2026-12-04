import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Point = [number, number, number];
export type Surface = (angle: number, height: number, offset?: number) => Point;
export type Layer = "cloth" | "metal" | "light";
type Dye = string | ((a: number, t: number) => THREE.Color);
const TAU = 2 * Math.PI;

export function around(a: number, y: number, r: number, depth = 0.9): Point {
  return [Math.sin(a) * r, y, Math.cos(a) * r * depth];
}

export function shell(
  bottom: (a: number) => number,
  top: (a: number) => number,
  radius: (a: number, t: number) => number,
  depth = 0.9,
): Surface {
  return (a, t, offset = 0) => around(a, THREE.MathUtils.lerp(bottom(a), top(a), t), radius(a, t) + offset, depth);
}

export function bands(...values: number[]) {
  return (t: number) => {
    const u = THREE.MathUtils.clamp(t, 0, 1) * (values.length - 1),
      i = Math.min(Math.floor(u), values.length - 2);
    return THREE.MathUtils.lerp(values[i], values[i + 1], u - i);
  };
}

export function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export class TailorPattern {
  private pieces: Record<Layer, THREE.BufferGeometry[]> = { cloth: [], metal: [], light: [] };

  private add(g: THREE.BufferGeometry, dye: string | undefined, layer: Layer) {
    if (dye) {
      const c = new THREE.Color(dye),
        count = g.getAttribute("position").count,
        rgb = new Float32Array(3 * count);
      for (let i = 0; i < count; i++) c.toArray(rgb, i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    }
    const result = g.index ? g.toNonIndexed() : g;
    if (result !== g) g.dispose();
    result.deleteAttribute("uv");
    this.pieces[layer].push(result);
  }

  panel(point: (u: number, v: number) => Point, dye: Dye, uSteps: number, vSteps: number, layer: Layer = "cloth") {
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= vSteps; j++)
      for (let i = 0; i <= uSteps; i++) {
        const u = i / uSteps,
          v = j / vSteps;
        positions.push(...point(u, v));
        if (typeof dye === "function") dye(u, v).toArray(colors, colors.length);
        if (j && i) {
          const k = j * (uSteps + 1) + i;
          indices.push(k - uSteps - 2, k - uSteps - 1, k, k - uSteps - 2, k, k - 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    if (colors.length) g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    this.add(g, typeof dye === "string" ? dye : undefined, layer);
  }

  garment(s: Surface, dye: Dye, uSteps = 64, vSteps = 9) {
    this.panel((u, v) => s(u * TAU - Math.PI, v), dye, uSteps, vSteps);
  }

  band(s: Surface, lo: number, hi: number, color: Dye, offset = 0.005, layer: Layer = "cloth") {
    this.panel((u, v) => s(u * TAU - Math.PI, lo + v * (hi - lo), offset), color, 64, 2, layer);
  }

  /** Curved piece cut in garment coordinates, with independently shaped left and right edges. */
  inset(
    s: Surface,
    edge: (v: number) => [number, number, number],
    dye: Dye,
    offset = 0.01,
    layer: Layer = "cloth",
    steps = 12,
  ) {
    this.panel(
      (u, v) => {
        const [l, r, t] = edge(v);
        return s(THREE.MathUtils.lerp(l, r, u), t, offset);
      },
      dye,
      steps,
      steps,
      layer,
    );
  }

  stitch(path: (u: number) => Point, n: number, r: number, color: string, layer: Layer = "cloth", closed = false) {
    const pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...path(i / n)));
    if (closed) pts.pop();
    const curve = new THREE.CatmullRomCurve3(pts, closed, "centripetal");
    this.add(new THREE.TubeGeometry(curve, n, r, 5, closed), color, layer);
  }

  rim(s: Surface, t: number, r: number, color: string, offset = 0.006, layer: Layer = "cloth") {
    this.stitch((u) => s(u * TAU - Math.PI, t, offset), 72, r, color, layer, true);
  }

  bead(point: Point, scale: Point, dye: string, layer: Layer = "metal", rotation: Point = [0, 0, 0]) {
    const g = new THREE.SphereGeometry(1, 12, 8).scale(...scale);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))).translate(...point);
    this.add(g, dye, layer);
  }

  finish() {
    const batch = (layer: Layer) => {
      const parts = this.pieces[layer];
      if (!parts.length) return null;
      const mesh = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      return mesh;
    };
    return { cloth: batch("cloth")!, metal: batch("metal"), light: batch("light") };
  }
}
