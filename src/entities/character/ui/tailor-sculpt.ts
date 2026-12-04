import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Point = [number, number, number];
export type Finish = "cloth" | "metal" | "pearl" | "glass" | "glow";
export type Batch = { geometry: THREE.BufferGeometry; finish: Finish };
export const TAU = Math.PI * 2;

export const finishes = {
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.31,
    metalness: 0.52,
    side: THREE.DoubleSide,
  }),
  pearl: new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.13,
    iridescence: 0.48,
    iridescenceIOR: 1.37,
    clearcoat: 0.26,
    side: THREE.DoubleSide,
  }),
  glass: new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.23,
    clearcoat: 0.77,
    side: THREE.DoubleSide,
  }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }),
} satisfies Record<Finish, THREE.Material>;

/** Static colored parts with the same finish share one draw call and one geometry per design. */
export class TailorSculpt {
  private pieces = new Map<Finish, THREE.BufferGeometry[]>();

  private add(g: THREE.BufferGeometry, color: string | ((i: number) => string), finish: Finish) {
    const count = g.getAttribute("position").count,
      colors = new Float32Array(count * 3),
      tint = new THREE.Color();
    if (typeof color === "string") tint.set(color);
    for (let i = 0; i < count; i++) {
      if (typeof color === "function") tint.set(color(i));
      tint.toArray(colors, i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i));
    // None of these painted surfaces samples a texture.
    g.deleteAttribute("uv");
    const parts = this.pieces.get(finish) ?? [];
    parts.push(g);
    this.pieces.set(finish, parts);
  }

  oval(p: Point, scale: Point, color: string, finish: Finish = "cloth", rotation: Point = [0, 0, 0]) {
    const g = new THREE.SphereGeometry(1, 18, 12).scale(...scale);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation))).translate(...p);
    this.add(g, color, finish);
  }

  tube(points: Point[], radius: number, color: string, finish: Finish = "metal", closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      closed,
      "centripetal",
    );
    this.add(new THREE.TubeGeometry(curve, Math.max(8, points.length * 3), radius, 7, closed), color, finish);
  }

  ring(
    p: Point,
    r: number,
    width: number,
    color: string,
    finish: Finish = "metal",
    rotation: Point = [0, 0, 0],
    scale: Point = [1, 1, 1],
  ) {
    const g = new THREE.TorusGeometry(r, width, 9, 52).scale(...scale);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation))).translate(...p);
    this.add(g, color, finish);
  }

  /** A two-sided panel, dome, spindle or ribbon with a fitted silhouette and vertex-painted detail. */
  surface(
    nu: number,
    nv: number,
    point: (u: number, v: number) => Point,
    color: string | ((u: number, v: number) => string),
    finish: Finish = "cloth",
  ) {
    const positions: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        positions.push(...point(i / nu, j / nv));
        if (i < nu && j < nv) {
          const a = j * (nu + 1) + i;
          indices.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    this.add(
      g,
      typeof color === "string" ? color : (i) => color((i % (nu + 1)) / nu, Math.floor(i / (nu + 1)) / nv),
      finish,
    );
  }

  lathe(
    p: Point,
    profile: [number, number][],
    color: string,
    finish: Finish = "metal",
    stretch: Point = [1, 1, 1],
  ) {
    const g = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      36,
    )
      .scale(...stretch)
      .translate(...p);
    this.add(g, color, finish);
  }

  finish(): Batch[] {
    return Array.from(this.pieces, ([finish, parts]) => {
      const geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      return { geometry, finish };
    });
  }
}

export const gold = "#dda960",
  paleGold = "#f1d5a0",
  brass = "#ad7740",
  navy = "#304759",
  cream = "#f2dec0";
export const radial = (a: number, r: number, y: number, depth = 0.9): Point => [
  r * Math.sin(a),
  y,
  depth * r * Math.cos(a),
];
export function around(n: number, f: (angle: number) => Point) {
  return Array.from({ length: n }, (_, i) => f((i * TAU) / n));
}

export function strap(s: TailorSculpt, point: (t: number) => Point, width: number, color: string, edge: string) {
  const edgeAt = (a: number, h: number): Point => {
    const [x, y, z] = point(a);
    return [x, y + h, z];
  };
  s.surface(60, 2, (u, v) => edgeAt(u * TAU, (v - 0.5) * width), color);
  for (const side of [-1, 1])
    s.tube(
      around(48, (a) => edgeAt(a, side * width * 0.43)),
      0.004,
      edge,
      "cloth",
      true,
    );
}

export function star(s: TailorSculpt, p: Point, r: number, color: string, finish: Finish = "metal") {
  s.surface(
    10,
    3,
    (u, v) => {
      const a = (Math.round(u * 10) * Math.PI) / 5 + Math.PI / 2;
      const radius = Math.round(u * 10) % 2 ? r * 0.43 : r;
      return [p[0] + Math.cos(a) * radius * v, p[1] + Math.sin(a) * radius * v, p[2] + r * 0.32 * (1 - v)];
    },
    color,
    finish,
  );
}
