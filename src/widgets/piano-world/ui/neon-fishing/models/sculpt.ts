import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Point = readonly [number, number, number];
/** An elliptical cross section along the spine from tail to head. */
export type Ring = readonly [x: number, y: number, height: number, breadth: number, z?: number];
type Tint = (x: number, y: number, z: number, up: number, angle: number) => string | undefined;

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

  add(g: THREE.BufferGeometry, color: string) {
    const count = g.getAttribute("position").count;
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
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
        const f = k / steps;
        const at = (i: number) => THREE.MathUtils.lerp(a[i] ?? 0, b[i] ?? 0, f);
        const x = at(0),
          cy = at(1),
          ry = at(2),
          rz = at(3),
          cz = at(4);
        for (let i = 0; i < sides; i++) {
          const angle = (i / sides) * 2 * Math.PI;
          const up = Math.sin(angle),
            y = cy + ry * up,
            z = cz + rz * Math.cos(angle);
          positions.push(x, y, z);
          col.copy(side).lerp(up > 0 ? dorsal : ventral, Math.abs(up) ** 1.4);
          const mark = tint?.(x, y, z, up, angle);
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
    const path = points.map((p) => new THREE.Vector3(...p));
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
      const radius = radii[j] ?? radii[radii.length - 1];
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
      const last = (points.length - 1) * sides;
      indices.push(0, i, i + 1, last, last + i + 1, last + i);
    }
    this.add(geometry(positions, indices), color);
  }

  /** A thin volumetric fin, triangulated in its dominant plane (including notched/forked outlines). */
  fin(outline: readonly Point[], color: string, thickness = 0.024, rimColor = color) {
    const points = outline.map((p) => new THREE.Vector3(...p));
    if (points.length < 3) return;
    const normal = new THREE.Vector3();
    points.forEach((p, i) => normal.add(new THREE.Vector3().crossVectors(p, points[(i + 1) % points.length])));
    if (normal.lengthSq() < 1e-12) return;
    normal.normalize();
    const u = new THREE.Vector3().subVectors(points[1], points[0]).normalize();
    const v = new THREE.Vector3().crossVectors(normal, u);
    const contour = points.map((p) => new THREE.Vector2(p.dot(u), p.dot(v)));
    const faces = THREE.ShapeUtils.triangulateShape(contour, []);
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const face = new THREE.Color(color),
      rim = new THREE.Color(rimColor);
    const n = points.length;
    // Three loops form the gently bevelled leading and trailing edges.
    for (const depth of [-0.5, 0, 0.5]) {
      points.forEach((p) => {
        const edge = p.clone().addScaledVector(normal, thickness * depth);
        positions.push(edge.x, edge.y, edge.z);
        const c = depth === 0 ? rim : face;
        colors.push(c.r, c.g, c.b);
      });
    }
    faces.forEach(([a, b, c]) => indices.push(c, b, a, 2 * n + a, 2 * n + b, 2 * n + c));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (const offset of [0, n])
        indices.push(offset + i, offset + j, offset + n + i, offset + j, offset + n + j, offset + n + i);
    }
    this.parts.push(geometry(positions, indices, colors));
  }

  eye(center: Point, radius: number, iris = "#eebc66") {
    const [x, y, z] = center,
      out = Math.sign(z) || 1;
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
