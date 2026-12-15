import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HARP, HARP_STRINGS } from "../../engine/island";

const FIRST = HARP_STRINGS[0].x;
const LAST = HARP_STRINGS[HARP_STRINGS.length - 1].x;
const PILLAR = FIRST - 0.36;
const TREBLE = LAST + 0.27;
export const HARP_STRING_BASE = 0.35;
const PEG_OFFSET = 0.075;

function neckHeight(x: number) {
  const t = (x - FIRST) / (LAST - FIRST);
  // Deep shoulder on the bass side, with a small upsweep at the treble tip.
  return HARP.height - 0.6 + HARP_STRING_BASE + PEG_OFFSET
    - HARP.height * 0.55 * t - 0.74 * Math.sin(Math.PI * t) ** 2;
}

/** Only the rendered lengths change. Strip positions and notes remain in engine/island. */
export function harpStringLength(x: number) {
  return neckHeight(x) - HARP_STRING_BASE - PEG_OFFSET;
}

const STRING_TAGS = HARP_STRINGS.map((_, i) => `harp:${i}`);

/** The cylinder matrices never move. Only upload the offset and glow of a
 * plucked string, including one final update when it comes to rest. */
function updatePlucks(plucks: THREE.InstancedBufferAttribute, hits: ReadonlyMap<string, number>, now: number) {
  let changed = false;
  for (let i = 0; i < STRING_TAGS.length; i++) {
    const hit = hits.get(STRING_TAGS[i]);
    const t = hit === undefined ? Infinity : now - hit;
    if (t >= 0 && t < 1.5) {
      const shimmer = Math.exp(-t * 2.5);
      plucks.setXY(i, Math.sin(t * 60) * .04 * shimmer, shimmer);
    } else if (plucks.getY(i)) {
      plucks.setXY(i, 0, 0);
    } else continue;
    changed = true;
  }
  if (changed) plucks.needsUpdate = true;
}

export function buildHarpStrings() {
  const geometry = new THREE.CylinderGeometry(.038, .038, 1, 8);
  const plucks = new THREE.InstancedBufferAttribute(new Float32Array(HARP_STRINGS.length * 2), 2);
  geometry.setAttribute("aPluck", plucks.setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.MeshStandardMaterial({
    color: "#f7cf77", emissive: "#ffb35c", transparent: true, depthWrite: false,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "attribute vec2 aPluck;\nvarying float vGlow;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n transformed.x += aPluck.x; vGlow = .16 + 2. * aPluck.y;");
    shader.fragmentShader = "varying float vGlow;\n" + shader.fragmentShader.replace(
      "#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance *= vGlow;");
  };
  const mesh = new THREE.InstancedMesh(geometry, material, HARP_STRINGS.length);
  const matrix = new THREE.Matrix4();
  HARP_STRINGS.forEach(({ x }, i) => {
    const height = harpStringLength(x);
    mesh.setMatrixAt(i, matrix.makeScale(1, height, 1).setPosition(x, HARP_STRING_BASE + height / 2, 0));
  });
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += .04;
  return {
    mesh, plucks,
    update(hits: ReadonlyMap<string, number>, now: number, passage: number) {
      material.opacity = 1 - THREE.MathUtils.smoothstep(passage, 0, .8);
      mesh.visible = material.opacity > 0;
      if (mesh.visible) updatePlucks(plucks, hits, now);
    },
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

function sweep(path: THREE.Curve<THREE.Vector3>, radius: number, steps: number, depth = 1) {
  return new THREE.TubeGeometry(path, steps, radius, 10, false).scale(1, 1, depth);
}

function merge(parts: THREE.BufferGeometry[]) {
  const flat = parts.map((part) => part.index ? part.toNonIndexed() : part);
  const geometry = mergeGeometries(flat);
  new Set([...parts, ...flat]).forEach((part) => part.dispose());
  return geometry;
}

function neck(z = 0) {
  return new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => {
    const x = PILLAR + (TREBLE - PILLAR) * i / 14;
    return new THREE.Vector3(x, neckHeight(x), z);
  }));
}

function trebleBrace() {
  return new THREE.CubicBezierCurve3(
    new THREE.Vector3(TREBLE - 0.06, 0.32, 0),
    new THREE.Vector3(TREBLE + 0.48, 0.78, 0),
    new THREE.Vector3(TREBLE + 0.27, neckHeight(TREBLE) - 0.54, 0),
    new THREE.Vector3(TREBLE, neckHeight(TREBLE), 0),
  );
}

export function buildHarpWood() {
  const width = LAST - FIRST + 0.98;
  const center = (FIRST + LAST) / 2;
  return merge([
    new RoundedBoxGeometry(width, 0.34, 0.68, 2, 0.13).translate(center, 0.17, 0),
    new RoundedBoxGeometry(width - 0.12, 0.15, 0.51, 2, 0.07).translate(center, 0.325, 0),
    sweep(neck(), 0.165, 48, 0.94),
    sweep(trebleBrace(), 0.11, 20),
    new THREE.LatheGeometry([
      [0, 0.26], [0.26, 0.26], [0.28, 0.31], [0.26, 0.38], [0.18, 0.47],
      [0.15, 0.63], [0.125, 1.1], [0.15, 3.5], [0.135, 4.9],
      [0.15, neckHeight(PILLAR) - 0.35], [0.22, neckHeight(PILLAR) - 0.19],
      [0.19, neckHeight(PILLAR)], [0, neckHeight(PILLAR) + 0.15],
    ].map(([r, y]) => new THREE.Vector2(r, y)), 24).translate(PILLAR, 0, 0),
    new THREE.SphereGeometry(0.17, 16, 12).translate(PILLAR, neckHeight(PILLAR), 0),
    new THREE.SphereGeometry(0.12, 14, 10).translate(TREBLE, neckHeight(TREBLE), 0),
  ]);
}

export function buildHarpBrass() {
  const center = (FIRST + LAST) / 2;
  const width = LAST - FIRST + 0.55;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    parts.push(sweep(neck(0.143 * side), 0.021, 48));
    parts.push(new RoundedBoxGeometry(width, 0.034, 0.025, 1, 0.011).translate(center, 0.19, 0.335 * side));
  }
  for (const [y, radius] of [[0.37, 0.263], [0.57, 0.159], [neckHeight(PILLAR) - 0.2, 0.216]]) {
    parts.push(new THREE.TorusGeometry(radius, 0.028, 8, 24).rotateX(Math.PI / 2).translate(PILLAR, y, 0));
  }
  for (const { x } of HARP_STRINGS) {
    parts.push(new THREE.CylinderGeometry(0.042, 0.042, 0.37, 10).rotateX(Math.PI / 2).translate(x, neckHeight(x), 0));
    parts.push(new THREE.CylinderGeometry(0.049, 0.049, 0.035, 10).translate(x, 0.408, 0));
    parts.push(new THREE.TorusGeometry(.065, .012, 4, 12).translate(x, neckHeight(x), .16));
    parts.push(new THREE.OctahedronGeometry(.067).scale(1.45, 1, .39).translate(x, .187, .349));
  }
  // A brass sun at each end of the neck.
  for (const [x, y, size, z] of [[PILLAR, neckHeight(PILLAR), .26, .175], [TREBLE, neckHeight(TREBLE), .14, .142]]) {
    parts.push(new THREE.TorusGeometry(size, .032, 6, 28).translate(x, y, z));
    parts.push(new THREE.SphereGeometry(size * .43, 10, 6).scale(1, 1, .54).translate(x, y, z));
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI * i / 4;
      parts.push(new THREE.OctahedronGeometry(size).scale(.17, .42, .08)
        .translate(0, size * .84, 0).rotateZ(angle).translate(x, y, z));
    }
  }
  return merge(parts);
}
