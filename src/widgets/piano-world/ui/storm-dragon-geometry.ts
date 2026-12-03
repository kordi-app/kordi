import * as THREE from "three";
import { mergeParts, paint } from "./island/shared";

type Point = [number, number, number];
// x, centre height, centre depth, vertical radius, lateral radius
type Section = [number, number, number, number, number];

const HIDE = "#625775";
const CREST = "#afa2b1";
const HORN = "#dbbd95";
const TALON = "#ad987e";

function combine(parts: THREE.BufferGeometry[]) {
  // Lofted surfaces and membranes carry baked colour but need no UVs.
  for (const part of parts) part.deleteAttribute("uv");
  return mergeParts(parts)!;
}

/** Elliptical cross sections carry the curve continuously through the tail, chest and skull. */
function loft(sections: Section[], upper: string, lower: string, sides = 12) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const back = new THREE.Color(upper);
  const belly = new THREE.Color(lower);
  const tone = new THREE.Color();
  sections.forEach(([x, y, z, ry, rz], row) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const height = Math.cos(a);
      positions.push(x, y + height * ry, z + Math.sin(a) * rz);
      tone.copy(back).lerp(belly, THREE.MathUtils.smoothstep(-height, 0.25, 0.85));
      colors.push(tone.r, tone.g, tone.b);
      if (row === sections.length - 1) continue;
      const j = row * sides + i;
      const k = row * sides + (i + 1) % sides;
      indices.push(j, k, j + sides, k, k + sides, j + sides);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function taper(start: Point, end: Point, base: number, tip: number, color: string) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const part = new THREE.CylinderGeometry(tip, base, direction.length(), 7);
  const rotation = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.normalize());
  part.applyQuaternion(rotation);
  const mid = a.lerp(b, 0.5);
  return paint(part.translate(mid.x, mid.y, mid.z), color);
}

function oval(center: Point, radii: Point, color: string) {
  return paint(new THREE.SphereGeometry(1, 10, 6).scale(...radii).translate(...center), color);
}

export function dragonBody() {
  const parts = [loft([
    [-4.2, 0.47, -0.48, 0, 0], [-3.66, 0.27, -0.43, 0.09, 0.09],
    [-2.95, 0.0, -0.34, 0.15, 0.17], [-2.12, -0.18, -0.13, 0.23, 0.27],
    [-1.43, -0.11, 0, 0.4, 0.45], [-0.94, 0.03, 0, 0.58, 0.53],
    [-0.24, 0.12, 0, 0.64, 0.58], [0.42, 0.18, 0, 0.72, 0.68],
    [0.91, 0.32, 0, 0.63, 0.55], [1.27, 0.58, 0, 0.44, 0.37],
    [1.52, 0.92, 0, 0.37, 0.33], [1.83, 1.1, 0, 0.3, 0.29],
    [2.11, 1.15, 0, 0.43, 0.39], [2.43, 1.18, 0, 0.39, 0.39],
    [2.65, 1.12, 0, 0.23, 0.30], [3.05, 1.08, 0, 0.2, 0.26],
    [3.26, 1.08, 0, 0.14, 0.23], [3.31, 1.08, 0, 0, 0],
  ], HIDE, "#b5957b")];
  for (const side of [-1, 1]) {
    // Swept two-part horns, brow ridges and a nostril in the squared snout.
    const hornBend: Point = [1.89, 1.78, side * 0.41];
    parts.push(
      taper([2.18, 1.43, side * 0.24], hornBend, 0.17, 0.105, "#ac8c72"),
      taper(hornBend, [1.52, 1.95, side * 0.54], 0.107, 0, HORN),
      taper([2.2, 1.49, side * 0.32], [2.64, 1.34, side * 0.34], 0.115, 0.05, CREST),
      oval([3.14, 1.17, side * 0.207], [0.073, 0.043, 0.032], "#261e33"),
      taper([2.82, 0.97, side * 0.21], [2.83, 0.79, side * 0.2], 0.049, 0, HORN),
    );
    // Haunch, bent shin, foot and hooked toes trail below each flank.
    const knee: Point = [-0.60, -0.36, side * 0.46];
    const heel: Point = [-1.20, -0.75, side * 0.52];
    const foot: Point = [-1.05, -0.94, side * 0.56];
    parts.push(
      oval([-0.91, -0.10, side * 0.38], [0.46, 0.45, 0.26], HIDE),
      taper([-0.96, 0.01, side * 0.41], knee, 0.25, 0.18, HIDE),
      taper(knee, heel, 0.17, 0.09, "#74607a"), taper(heel, foot, 0.11, 0.09, "#8f7581"),
      taper(foot, [-0.79, -1.01, side * 0.62], 0.073, 0, TALON),
      taper(foot, [-0.88, -1.08, side * 0.48], 0.064, 0, TALON),
    );
  }
  for (const [x, y, height] of [[-2.2, 0.03, 0.18], [-1.58, 0.23, 0.28], [-0.97, 0.56, 0.34],
    [-0.38, 0.70, 0.4], [0.19, 0.79, 0.42], [0.77, 0.88, 0.4], [1.31, 1.02, 0.27], [1.66, 1.24, 0.21]]) {
    parts.push(taper([x, y, 0], [x - height * 0.84, y + height, 0], height * 0.39, 0, CREST));
  }
  return combine(parts);
}

/** The lower jaw is local to its hinge behind the cheek. */
export function dragonJaw() {
  return loft([
    [-0.10, 0, 0, 0, 0], [0.02, 0, 0, 0.18, 0.28], [0.40, -0.04, 0, 0.14, 0.27],
    [0.79, -0.05, 0, 0.09, 0.22], [1.01, -0.03, 0, 0.064, 0.16], [1.06, -0.02, 0, 0, 0],
  ], "#c77369", "#a18a83");
}

export function dragonEyes() {
  return combine([-1, 1].map((s) => oval([2.46, 1.29, s * 0.359], [0.14, 0.076, 0.064], "#ffc56e")));
}

/** Folded membrane panels share a raised wrist; the scallops sit between fingertips. */
export function dragonWing() {
  const root: Point = [0, 0, 0];
  const elbow: Point = [-0.30, 0.53, 1.03];
  const wrist: Point = [0.64, 1.13, 1.91];
  const tips: Point[] = [[-0.36, 1.31, 3.83], [-1.32, 0.67, 3.12], [-1.88, 0.27, 2.1], [-1.80, 0.03, 1.01]];
  const edge: Point[] = [root, elbow, tips[0], [-0.78, 0.91, 3.13], tips[1], [-1.38, 0.56, 2.50],
    tips[2], [-1.54, 0.28, 1.45], tips[3], [-1.02, -0.08, 0.14], root];
  const vertices: number[] = [];
  const colors: number[] = [];
  const ridge = new THREE.Color("#ab6072");
  const hem = new THREE.Color("#634459");
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i];
    const b = edge[i + 1];
    vertices.push(...wrist, ...a, ...b);
    colors.push(ridge.r, ridge.g, ridge.b, hem.r, hem.g, hem.b, hem.r, hem.g, hem.b);
  }
  const membrane = new THREE.BufferGeometry();
  membrane.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  membrane.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  membrane.computeVertexNormals();
  return combine([membrane, taper(root, elbow, 0.245, 0.15, HIDE), taper(elbow, wrist, 0.155, 0.105, CREST),
    taper(wrist, [0.84, 1.46, 2.12], 0.084, 0, HORN),
    ...tips.map((tip, i) => taper(wrist, tip, i === 0 ? 0.10 : 0.061, 0.012, i === 0 ? CREST : "#865f70")),
  ]);
}
