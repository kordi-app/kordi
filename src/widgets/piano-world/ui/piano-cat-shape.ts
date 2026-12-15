import { CAT_STRIDE } from "../engine/cat-walk";
import * as THREE from "three";

const coat = new THREE.Color("#b98254");
const amber = new THREE.Color("#d3a167");
const cream = new THREE.Color("#efe1c9");
const stripe = new THREE.Color("#644338");
const smooth = THREE.MathUtils.smoothstep;

/** Cross-sections in z, center height, belly width and height. */
const RIBS = [
  [-0.51, 0.39, 0.012, 0.016], [-0.46, 0.39, 0.155, 0.151],
  [-0.34, 0.375, 0.247, 0.219], [-0.18, 0.38, 0.255, 0.224],
  [0.00, 0.388, 0.222, 0.213], [0.16, 0.40, 0.234, 0.235],
  [0.30, 0.449, 0.219, 0.23], [0.41, 0.52, 0.166, 0.207],
  [0.49, 0.555, 0.119, 0.131], [0.531, 0.564, 0.008, 0.009],
] as const;

export function catBody() {
  const width = new THREE.CatmullRomCurve3(RIBS.map(([z, y, rx]) => new THREE.Vector3(z, y, rx)));
  const height = new THREE.CatmullRomCurve3(RIBS.map(([z, , , ry]) => new THREE.Vector3(z, ry, 0)));
  const loops = 48, sides = 40;
  const positions: number[] = [], colors: number[] = [], index: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), color = new THREE.Color();
  for (let ring = 0; ring <= loops; ring++) {
    const t = ring / loops;
    width.getPoint(t, a);
    height.getPoint(t, b);
    for (let side = 0; side < sides; side++) {
      const angle = side * 2 * Math.PI / sides;
      const up = Math.cos(angle), across = Math.sin(angle);
      positions.push(across * a.z, a.y + b.y * up, a.x);
      const belly = 1 - smooth(up, -0.80, -0.28);
      const bands = smooth(Math.cos(a.x * 33 + (1 - up) * 2.15 + Math.sin(across * 7) * 0.18), 0.43, 0.86);
      const saddle = bands * smooth(up, -0.36, 0.46) * (0.34 + 0.20 * smooth(up, 0.55, 1));
      color.copy(coat).lerp(amber, 0.36 + 0.22 * (1 - up)).lerp(cream, belly * 0.78).lerp(stripe, saddle);
      colors.push(color.r, color.g, color.b);
      if (ring < loops) {
        const here = ring * sides + side, next = ring * sides + (side + 1) % sides;
        index.push(here, here + sides, next, next, here + sides, next + sides);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function catFace() {
  const g = new THREE.SphereGeometry(1, 48, 32);
  const positions = g.getAttribute("position"), colors: number[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const cheek = (1 - smooth(y, -0.63, -0.09)) * smooth(z, -0.30, 0.55);
    const back = 1 - smooth(z, -0.60, 0.24);
    const brow = smooth(y, 0.28, 0.57) * smooth(z, 0.35, 0.75) * (1 - smooth(Math.abs(x), 0.56, 0.74));
    const stripes = Math.max(back * smooth(Math.sin(y * 18 + z * 5), 0.1, 0.9) * 0.45,
      brow * smooth(Math.cos(x * 20 + 1.7 * (1 - y)), 0.49, 0.92) * 0.42);
    color.copy(amber).lerp(coat, 0.38).lerp(cream, 0.78 * cheek).lerp(stripe, stripes);
    colors.push(color.r, color.g, color.b);
    // Slightly fuller cheekbones and tapered lower jaw.
    positions.setX(i, x * (1.015 + 0.06 * (1 - smooth(Math.abs(y + 0.15), 0.15, 0.64))));
  }
  g.computeVertexNormals();
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

export function catEar() {
  const outline = new THREE.Shape();
  outline.moveTo(-0.094, -0.038);
  outline.bezierCurveTo(-0.118, 0.015, -0.085, 0.133, -0.040, 0.201);
  outline.bezierCurveTo(-0.024, 0.228, -0.007, 0.235, 0.012, 0.212);
  outline.bezierCurveTo(0.045, 0.164, 0.085, 0.055, 0.093, -0.023);
  outline.quadraticCurveTo(0.06, -0.065, -0.094, -0.038);
  return new THREE.ExtrudeGeometry(outline, {
    depth: 0.042, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 9,
  }).translate(0, 0, -0.022);
}

export function catTail() {
  const rings = 36, sides = 12;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.055, -0.17),
    new THREE.Vector3(0.025, 0.16, -0.32), new THREE.Vector3(0.055, 0.38, -0.43),
    new THREE.Vector3(0.105, 0.55, -0.44), new THREE.Vector3(0.17, 0.61, -0.37),
    new THREE.Vector3(0.198, 0.60, -0.28),
  ]);
  const g = new THREE.TubeGeometry(path, rings, 1, sides, false);
  const positions = g.getAttribute("position"), colors: number[] = [];
  const center = new THREE.Vector3(), offset = new THREE.Vector3(), color = new THREE.Color();
  for (let ring = 0; ring <= rings; ring++) {
    const progress = ring / rings;
    path.getPointAt(progress, center);
    const radius = (0.079 - progress * 0.045) * (1 - 0.93 * smooth(progress, 0.90, 1));
    const band = smooth(Math.cos(progress * Math.PI * 12), 0.05, 0.7);
    color.copy(coat).lerp(stripe, 0.50 * band + 0.46 * smooth(progress, 0.84, 0.97));
    for (let side = 0; side <= sides; side++) {
      const i = ring * (sides + 1) + side;
      offset.fromBufferAttribute(positions, i).sub(center).multiplyScalar(radius).add(center);
      positions.setXYZ(i, offset.x, offset.y, offset.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

const STANCE = 0.61;

export function sampleCatPaw(cycle: number, offset: number, out: THREE.Vector2) {
  const phase = (cycle + offset) % 1;
  const extent = CAT_STRIDE * STANCE * 0.5;
  if (phase < STANCE) return out.set(extent - phase * CAT_STRIDE, 0);
  const swing = (phase - STANCE) / (1 - STANCE);
  return out.set(extent + CAT_STRIDE * (smooth(swing, 0, 1) - phase), Math.sin(swing * Math.PI) ** 1.6 * 0.078);
}
