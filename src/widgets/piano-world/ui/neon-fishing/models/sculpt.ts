import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Point = readonly [number, number, number];
/** An elliptical cross section along the spine from tail to head. */
export type Ring = readonly [x: number, y: number, height: number, breadth: number, z?: number];
type Tint = (x: number, y: number, z: number, up: number, angle: number, base: THREE.Color) => string | THREE.Color | undefined;

function stationSlope(prev: Ring, station: Ring, next: Ring, axis: number) {
  const spanA = station[0] - prev[0], spanB = next[0] - station[0];
  if (spanA <= 0 || spanB <= 0) return 0;
  const dA = ((station[axis] ?? 0) - (prev[axis] ?? 0)) / spanA;
  const dB = ((next[axis] ?? 0) - (station[axis] ?? 0)) / spanB;
  if (dA * dB <= 0) return 0;
  const wA = 2 * spanB + spanA, wB = spanB + 2 * spanA;
  return (wA + wB) / (wA / dA + wB / dB);
}

function ringAt(rings: readonly Ring[], i: number, t: number): Ring {
  const a = rings[i], b = rings[i + 1];
  const span = b[0] - a[0];
  const t2 = t * t, t3 = t2 * t;
  const at = (axis: number) => {
    const from = a[axis] ?? 0, to = b[axis] ?? 0;
    if (span <= 0 || from === to) return THREE.MathUtils.lerp(from, to, t);
    const secant = (to - from) / span;
    const mA = i > 0 ? stationSlope(rings[i - 1], a, b, axis) : secant;
    const mB = rings[i + 2] ? stationSlope(a, b, rings[i + 2], axis) : secant;
    const v = (2 * t3 - 3 * t2 + 1) * from + (t3 - 2 * t2 + t) * span * mA
      + (-2 * t3 + 3 * t2) * to + (t3 - t2) * span * mB;
    return THREE.MathUtils.clamp(v, Math.min(from, to), Math.max(from, to));
  };
  return [THREE.MathUtils.lerp(a[0], b[0], t), at(1), at(2), at(3), at(4)];
}

/** Rounded cross sections through the supplied design stations, shared by skin and markings. */
export function sampleBodyRing(rings: readonly Ring[], x: number): Ring {
  const last = rings.length - 1;
  if (x <= rings[0][0]) return rings[0];
  if (x >= rings[last][0]) return rings[last];
  let i = 0;
  while (i < last - 1 && rings[i + 1][0] < x) i++;
  const span = rings[i + 1][0] - rings[i][0];
  return ringAt(rings, i, span > 0 ? (x - rings[i][0]) / span : 0);
}

function geometry(positions: number[], indices: number[], colors?: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  if (colors) g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function connectRings(indices: number[], row: number, sides: number) {
  for (let i = 0; i < sides; i++) {
    const a = row * sides + i,
      b = row * sides + ((i + 1) % sides);
    indices.push(a, a + sides, b, b, a + sides, b + sides);
  }
}

/** Builds one indexed mesh with painted vertices, so scales and fin markings share a material. */
export class FishSculpt {
  private parts: THREE.BufferGeometry[] = [];

  add(g: THREE.BufferGeometry, color?: string) {
    if (color) {
      const count = g.getAttribute("position").count;
      const rgb = new THREE.Color(color);
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    this.parts.push(g);
  }

  body(rings: readonly Ring[], back: string, belly: string, flank = back, tint?: Tint) {
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    const dorsal = new THREE.Color(back),
      ventral = new THREE.Color(belly),
      side = new THREE.Color(flank);
    const col = new THREE.Color();
    const sides = 48;
    let row = 0;
    for (let j = 0; j < rings.length - 1; j++) {
      const a = rings[j],
        b = rings[j + 1];
      const steps = Math.max(2, Math.ceil(Math.abs(b[0] - a[0]) * 30));
      for (let k = 0; k < steps + (j === rings.length - 2 ? 1 : 0); k++, row++) {
        const [x, cy, ry, rz, cz = 0] = ringAt(rings, j, k / steps);
        for (let i = 0; i < sides; i++) {
          const angle = (i / sides) * 2 * Math.PI;
          const up = Math.sin(angle),
            y = cy + ry * up,
            z = cz + rz * Math.cos(angle);
          positions.push(x, y, z);
          col.copy(side).lerp(up > 0 ? dorsal : ventral, Math.abs(up) ** 1.4);
          const mark = tint?.(x, y, z, up, angle, col);
          if (mark) col.set(mark);
          colors.push(col.r, col.g, col.b);
        }
        if (row) connectRings(indices, row - 1, sides);
      }
    }
    for (const [end, start, winding] of [
      [0, 0, 1],
      [rings.length - 1, (row - 1) * sides, -1],
    ]) {
      const r = rings[end],
        center = positions.length / 3;
      positions.push(r[0], r[1], r[4] ?? 0);
      colors.push(side.r, side.g, side.b);
      for (let i = 0; i < sides; i++) indices.push(center, start + i, start + ((i + winding + sides) % sides));
    }
    this.parts.push(geometry(positions, indices, colors));
  }

  oval(center: Point, radii: Point, color: string, rotation: Point = [0, 0, 0]) {
    const g = new THREE.SphereGeometry(1, 18, 14);
    g.scale(...radii)
      .applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
      .translate(...center);
    this.add(g, color);
  }

  tube(points: readonly Point[], radii: readonly number[], color: string, sides = 9) {
    if (points.length < 2) return;
    const knots = points.map((p) => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(knots);
    const path = [knots[0]], widths = [radii[0]];
    for (let i = 1; i < knots.length; i++) {
      const length = knots[i - 1].distanceTo(knots[i]);
      // Keep straight rays cheap. Sample bends on longer barbels and gill covers.
      const steps = knots.length === 2 || sides <= 5 ? 1 : Math.min(5, Math.ceil(length / .034));
      const from = radii[Math.min(i - 1, radii.length - 1)];
      const to = radii[Math.min(i, radii.length - 1)];
      for (let j = 1; j <= steps; j++) {
        path.push(j === steps ? knots[i] : curve.getPoint((i - 1 + j / steps) / (knots.length - 1)));
        widths.push(THREE.MathUtils.lerp(from, to, j / steps));
      }
    }
    const positions: number[] = [],
      indices: number[] = [];
    const tangent = new THREE.Vector3(),
      normal = new THREE.Vector3(),
      binormal = new THREE.Vector3();
    for (let j = 0; j < path.length; j++) {
      tangent.subVectors(path[Math.min(j + 1, path.length - 1)], path[Math.max(0, j - 1)]).normalize();
      if (!j || Math.abs(normal.dot(tangent)) > 0.98) normal.set(0, 1, 0);
      if (Math.abs(normal.dot(tangent)) > 0.98) normal.set(0, 0, 1);
      normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
      binormal.crossVectors(normal, tangent).normalize();
      const radius = widths[j];
      for (let i = 0; i < sides; i++) {
        const theta = (i / sides) * Math.PI * 2;
        const p = path[j]
          .clone()
          .addScaledVector(normal, Math.cos(theta) * radius)
          .addScaledVector(binormal, Math.sin(theta) * radius);
        positions.push(p.x, p.y, p.z);
      }
      if (j) connectRings(indices, j - 1, sides);
    }
    for (let i = 1; i < sides - 1; i++) {
      const last = (path.length - 1) * sides;
      indices.push(0, i, i + 1, last, last + i + 1, last + i);
    }
    this.add(geometry(positions, indices), color);
  }

  /** A rounded thin fin with a solid edge, including notched/forked outlines. */
  fin(outline: readonly Point[], color: string, thickness = 0.024, rimColor = color) {
    if (outline.length < 3) return;
    // Round the silhouette itself. Limit the trim on long spines and deep forks.
    const corners = outline.map(p => new THREE.Vector3(...p));
    const points = corners.flatMap((p, i) => {
      const prev = corners[(i + corners.length - 1) % corners.length];
      const next = corners[(i + 1) % corners.length];
      const enter = prev.clone().sub(p), leave = next.clone().sub(p);
      const span = Math.min(enter.length(), leave.length());
      if (span < .007) return [p];
      enter.normalize();
      leave.normalize();
      // The midpoint moves cut * sin(turn / 2) / 2 from the control point.
      // Allow a broad arc on shallow bends, limiting tip and fork retreat to .023.
      const bend = Math.sqrt(Math.max(0, (1 + enter.dot(leave)) / 2));
      const cut = Math.min(.46 * span, .046 / Math.max(bend, .01));
      const a = p.clone().addScaledVector(enter, cut);
      const b = p.clone().addScaledVector(leave, cut);
      const steps = cut < .012 || bend < .15 ? 2 : bend > .8 ? 6 : 4;
      return new THREE.QuadraticBezierCurve3(a, p, b).getPoints(steps);
    });
    const normal = new THREE.Vector3();
    points.forEach((p, i) => normal.add(new THREE.Vector3().crossVectors(p, points[(i + 1) % points.length])));
    if (normal.lengthSq() < 1e-12) return;
    normal.normalize();
    const u = new THREE.Vector3().subVectors(corners[1], corners[0]).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u);
    const contour = points.map((p) => new THREE.Vector2(p.dot(u), p.dot(v)));
    const winding = Math.sign(THREE.ShapeUtils.area(contour)) || 1;
    const n = points.length;
    const bevels = contour.map((p, i) => {
      const enter = p.clone().sub(contour[(i + n - 1) % n]);
      const leave = contour[(i + 1) % n].clone().sub(p);
      const inset = Math.min(thickness * 0.36, enter.length() * 0.12, leave.length() * 0.12);
      enter.normalize();
      leave.normalize();
      const bx = (enter.y + leave.y) * -winding, by = (enter.x + leave.x) * winding;
      const size = Math.hypot(bx, by);
      return size > 1e-5 ? new THREE.Vector2(bx * inset / size, by * inset / size) : new THREE.Vector2();
    });
    const faces = THREE.ShapeUtils.triangulateShape(contour.map((p, i) => p.clone().add(bevels[i])), []);
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(n);
    const span = Math.max(...points.map(p => p.distanceTo(center)));
    const face = new THREE.Color(color),
      rim = new THREE.Color(rimColor);
    const bevel = face.clone().lerp(rim, 0.42);
    const loops = [
      { depth: -0.5, inset: 1, tint: face },
      { depth: -0.29, inset: 0.14, tint: bevel },
      { depth: 0, inset: 0, tint: rim },
      { depth: 0.29, inset: 0.14, tint: bevel },
      { depth: 0.5, inset: 1, tint: face },
    ];
    for (const loop of loops) {
      points.forEach((p, i) => {
        const radial = p.distanceTo(center) / span;
        const depth = thickness * loop.depth * (1.65 - .98 * radial ** 2);
        const edge = p.clone().addScaledVector(normal, depth)
          .addScaledVector(u, bevels[i].x * loop.inset)
          .addScaledVector(v, bevels[i].y * loop.inset);
        positions.push(edge.x, edge.y, edge.z);
        const shade = loop.tint.clone().lerp(rim, .28 * radial ** 2).multiplyScalar(.78 + .22 * radial);
        colors.push(shade.r, shade.g, shade.b);
      });
    }
    const last = (loops.length - 1) * n;
    faces.forEach(([a, b, c]) => indices.push(c, b, a, last + a, last + b, last + c));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let offset = 0; offset < last; offset += n)
        indices.push(offset + i, offset + j, offset + n + i, offset + j, offset + n + j, offset + n + i);
    }
    this.parts.push(geometry(positions, indices, colors));
  }

  eye(center: Point, radius: number, iris = "#eebc66", out = Math.sign(center[2]) || 1) {
    const [x, y, z] = center;
    this.oval(center, [radius, radius * 0.97, radius * 0.48], "#17232b");
    this.oval([x, y, z + out * radius * 0.26], [radius * 0.85, radius * 0.8, radius * 0.36], iris);
    this.oval(
      [x + radius * 0.08, y, z + out * radius * 0.49],
      [radius * 0.49, radius * 0.54, radius * 0.24],
      "#11212b",
    );
    this.oval(
      [x + radius * 0.24, y + radius * 0.24, z + out * radius * 0.66],
      [radius * 0.19, radius * 0.19, radius * 0.12],
      "#f4fbef",
    );
  }

  finish() {
    for (const g of this.parts) {
      const count = g.getAttribute("position").count;
      if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
      if (!g.getAttribute("normal")) g.computeVertexNormals();
      if (!g.getAttribute("uv")) {
        const position = g.getAttribute("position"),
          normal = g.getAttribute("normal");
        g.computeBoundingBox();
        const { min, max } = g.boundingBox!;
        const uv = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          const x = (position.getX(i) - min.x) / (max.x - min.x || 1);
          const y = (position.getY(i) - min.y) / (max.y - min.y || 1);
          const z = (position.getZ(i) - min.z) / (max.z - min.z || 1);
          const nx = Math.abs(normal.getX(i)),
            ny = Math.abs(normal.getY(i)),
            nz = Math.abs(normal.getZ(i));
          uv[i * 2] = nx > ny && nx > nz ? z : x;
          uv[i * 2 + 1] = ny > nx && ny > nz ? z : y;
        }
        g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      }
    }
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    return merged;
  }
}
