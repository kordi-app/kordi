import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";
import { FishSculpt, sampleBodyRing, type Point, type Ring } from "./sculpt";

export type XY = [number, number];
export const sides = [-1, 1] as const;

/** Lay scales and cheek stripes against either side of an elliptical body section. */
export function skin(rings: Ring[], x: number, y: number, side: number, lift = 0.004): Point {
  const [, cy, ry, rz, cz = 0] = sampleBodyRing(rings, x);
  const dy = (y - cy) / Math.max(0.001, ry);
  return [x, y, cz + side * (lift + rz * Math.sqrt(Math.max(0, 1 - dy * dy)))];
}

function paint(s: FishSculpt, vertices: Point[], indices: number[], color: string) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices.flat(), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  s.add(g, color);
}

/** Flat pigment follows the body curvature, including around the gill plate. */
export function flankLine(s: FishSculpt, rings: Ring[], points: XY[], color: string, width: number) {
  const knots = points.map(([x, y]) => new Vector3(x, y, 0));
  const curve = new CatmullRomCurve3(knots);
  const track: XY[] = [points[0]];
  for (let i = 1; i < knots.length; i++) {
    const steps = Math.max(2, Math.ceil(knots[i - 1].distanceTo(knots[i]) / .024));
    for (let j = 1; j <= steps; j++) {
      const { x, y } = curve.getPoint((i - 1 + j / steps) / (knots.length - 1));
      track.push([x, y]);
    }
  }
  for (const side of sides) {
    const vertices: Point[] = [],
      indices: number[] = [];
    for (let i = 0; i < track.length; i++) {
      const [x, y] = track[i],
        a = track[Math.max(0, i - 1)],
        b = track[Math.min(i + 1, track.length - 1)];
      const w = (width * (i === 0 || i === track.length - 1 ? 0.27 : 1)) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = (a[1] - b[1]) * w,
        dy = (b[0] - a[0]) * w;
      vertices.push(skin(rings, x - dx, y - dy, side, 0.005), skin(rings, x + dx, y + dy, side, 0.005));
      if (i > 0) {
        const j = 2 * i;
        indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
      }
    }
    if (side < 0) indices.reverse();
    paint(s, vertices, indices, color);
  }
}

export function speckle(
  s: FishSculpt,
  r: Ring[],
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  side: number,
  slant = 0,
) {
  const vertices: Point[] = [skin(r, x, y, side, 0.004)],
    indices: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      u = Math.cos(a) * rx,
      v = Math.sin(a) * ry;
    vertices.push(
      skin(
        r,
        x + u * Math.cos(slant) - v * Math.sin(slant),
        y + u * Math.sin(slant) + v * Math.cos(slant),
        side,
        0.004,
      ),
    );
    indices.push(0, i + 1, 1 + ((i + 1) % 10));
  }
  if (side < 0) indices.reverse();
  paint(s, vertices, indices, color);
}

/** Paint overlapping curved scale edges on the flank, fading them toward the tail and back. */
export function scaleHighlights(
  s: FishSculpt, rings: Ring[], from: number, to: number, spacing: number, color: string,
) {
  const rows = [-0.42, -0.2, 0.02, 0.24, 0.46];
  for (const side of sides) {
    const vertices: Point[] = [],
      indices: number[] = [];
    for (const [row, up] of rows.entries()) {
      for (let center = from + (row % 2) * spacing / 2; center < to; center += spacing) {
        const fade = Math.min(1, (center - from + spacing) / (spacing * 3), (to - center) / (spacing * 2));
        const radius = (row === 0 || row === rows.length - 1 ? 0.72 : 1) * fade;
        if (radius < 0.19) continue;
        const base = vertices.length;
        for (let i = 0; i < 7; i++) {
          const t = i / 3 - 1;
          const x = center - spacing * 0.36 * radius * (1 - t * t);
          const [, cy, ry] = sampleBodyRing(rings, x);
          const y = cy + ry * (up + t * 0.099 * radius);
          const width = spacing * 0.031 * radius * (1 - 0.85 * Math.abs(t));
          vertices.push(skin(rings, x - width, y, side, .003), skin(rings, x + width, y, side, .003));
          const v = base + 2 * i;
          if (i > 0) indices.push(v - 2, v - 1, v, v - 1, v + 1, v);
        }
      }
    }
    if (side < 0) indices.reverse();
    paint(s, vertices, indices, color);
  }
}

/** Delicate bilateral rays fan across the thin fin membrane. */
export function finRays(s: FishSculpt, root: XY, ends: XY[], color: string) {
  for (const side of sides)
    for (const [x, y] of ends) {
      const [rx, ry] = root;
      s.tube(
        [
          [rx, ry, 0.008 * side],
          [(rx + x) / 2, (ry + y) / 2, 0.009 * side],
          [rx + .88 * (x-rx), ry + .88 * (y-ry), 0.006 * side],
        ],
        [0.0035, 0.003, 0.0014],
        color,
        5,
      );
    }
}

export function midFin(s: FishSculpt, shape: XY[], color: string, edge?: string) {
  s.fin(
    shape.map(([x, y]): Point => [x, y, 0]),
    color,
    0.014,
    edge,
  );
}

export function pairFin(s: FishSculpt, shape: Point[], color: string, edge?: string) {
  for (const side of sides)
    s.fin(
      shape.map(([x, y, z]): Point => [x, y, z * side]),
      color,
      0.013,
      edge,
    );
}

export function eyes(s: FishSculpt, rings: Ring[], x: number, y: number, size: number, iris: string) {
  for (const side of sides) s.eye(skin(rings, x, y, side), size, iris, side);
}

/** The two pointed lobes narrow into a flexible notch between their trailing edges. */
export function forkTail(
  s: FishSculpt,
  root: number,
  length: number,
  height: number,
  color: string,
  ray: string,
  notch = 0.43,
) {
  const inner = root - (notch + .28 * (1 - notch)) * length;
  const shape: XY[] = [
    [root + 0.05, 0.04],
    [root - .32 * length, .46 * height],
    [root - .72 * length, .88 * height],
    [root - length, height],
    [root - 0.92 * length, 0.73 * height],
    [inner, .34 * height],
    [root - notch * length, 0],
    [inner, -.34 * height],
    [root - 0.93 * length, -0.75 * height],
    [root - length, -height],
    [root - .71 * length, -.86 * height],
    [root - .32 * length, -.45 * height],
    [root + 0.05, -0.04],
  ];
  midFin(s, shape, color, ray);
  finRays(s, [root, 0], [shape[3], shape[4], shape[5], shape[6], shape[7], shape[8], shape[9]], ray);
}

/** Short keel-like fins along a tuna or mackerel's caudal peduncle. */
export function finlets(s: FishSculpt, from: XY, to: XY, count: number, height: number, color: string) {
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = from[0] + t * (to[0] - from[0]);
    const y = from[1] + t * (to[1] - from[1]);
    for (const side of sides)
      midFin(
        s,
        [
          [x - 0.04, side * (y - 0.012)],
          [x - 0.032, side * (y + height)],
          [x + 0.041, side * y],
        ],
        color,
      );
  }
}

/** The gill cover is visibly delineated on both cheeks. */
export function gill(s: FishSculpt, r: Ring[], x: number, height: number, color: string) {
  flankLine(
    s,
    r,
    [
      [x + 0.04, height],
      [x - 0.018, height * 0.42],
      [x - 0.028, -0.012],
      [x, -height * 0.68],
      [x + 0.04, -height],
    ],
    color,
    0.009,
  );
}
