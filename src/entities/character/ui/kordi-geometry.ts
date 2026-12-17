import * as THREE from "three";

const DEPTH = 0.9;
// Radius and height in the standing pose, from the broad base to the crown of the head.
const profile = new THREE.SplineCurve([
  [0, 0.076], [0.132, 0.085], [0.25, 0.116], [0.351, 0.172], [0.429, 0.257],
  [0.481, 0.367], [0.506, 0.493], [0.51, 0.631], [0.505, 0.78], [0.498, 0.93],
  [0.482, 1.065], [0.439, 1.19], [0.363, 1.29], [0.255, 1.37], [0.13, 1.415], [0, 1.43],
].map(([r, y]) => new THREE.Vector2(r, y)));

// UVs wrap from 1 to 0 along this cut. Keep the separate UVs, but give
// coincident vertices one normal before the fallback meshes are shared.
function smoothSeam(geometry: THREE.LatheGeometry | THREE.SphereGeometry) {
  const normals = geometry.getAttribute("normal");
  // A lathe stores whole meridians. A sphere stores rings of latitude.
  const stride = geometry instanceof THREE.SphereGeometry ? geometry.parameters.widthSegments + 1 : 1;
  const gap = geometry instanceof THREE.LatheGeometry ? normals.count - geometry.parameters.points.length : stride - 1;
  const n = new THREE.Vector3(), other = new THREE.Vector3();
  for (let a = 0, b = gap; b < normals.count; a += stride, b += stride) {
    n.fromBufferAttribute(normals, a).add(other.fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, n.x, n.y, n.z);
    normals.setXYZ(b, n.x, n.y, n.z);
  }
}

export function makeBody(distant = false) {
  const geometry = new THREE.LatheGeometry(profile.getPoints(distant ? 30 : 60), distant ? 36 : 72).scale(1, 1, DEPTH);
  const positions = geometry.getAttribute("position");
  const colors = [];
  const warm = new THREE.Color("#e4d0be");
  const tint = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    tint.setRGB(1, 1, 1).lerp(warm, 0.55 * (1 - THREE.MathUtils.smoothstep(positions.getY(i), 0.08, 0.64)));
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  smoothSeam(geometry);
  return geometry;
}

/** Low, rounded toe and a higher heel, with a warm welt just above the flat sole. */
export function makeFoot(distant = false) {
  const geometry = new THREE.SphereGeometry(1, distant ? 16 : 32, distant ? 10 : 20);
  const positions = geometry.getAttribute("position");
  const sole = new THREE.Color("#96704d"), upper = new THREE.Color("#d1a577");
  const welt = new THREE.Color("#e0bc92"), tint = new THREE.Color();
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const height = y < -0.55 ? -0.55 + (y + 0.55) * 0.24 : y;
    positions.setXYZ(i, x * (0.155 + 0.018 * z), height * 0.095 + Math.max(y, 0) * (1 - z) * 0.024, z * 0.208);
    tint.copy(sole).lerp(upper, THREE.MathUtils.smoothstep(y, -0.56, -0.28));
    tint.lerp(welt, 0.42 * Math.exp(-(((y + 0.40) / 0.09) ** 2)));
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  smoothSeam(geometry);
  return geometry;
}

/** A pear-shaped mitten, pivoting at the narrow shoulder end. */
export function makeArm(distant = false) {
  const profile = new THREE.SplineCurve([
    [0, -0.31], [0.08, -0.285], [0.119, -0.20], [0.11, -0.115], [0.087, -0.035], [0.062, 0.025], [0, 0.065],
  ].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(distant ? 12 : 22);
  const geometry = new THREE.LatheGeometry(profile, distant ? 14 : 24).scale(1, 1, 0.9);
  const positions = geometry.getAttribute("position");
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const shade = 1 - 0.12 * THREE.MathUtils.smoothstep(positions.getY(i), -0.10, 0.05);
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  smoothSeam(geometry);
  return geometry;
}
