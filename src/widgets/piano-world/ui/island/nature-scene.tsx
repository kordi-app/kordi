"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { quality } from "../quality";
import { hash } from "../../engine/island";
import { BED_FLOWERS, BLOSSOMS, BUSHES, GRASS as ALL_GRASS, WILD_FLOWERS, ROCKS, TREES, woodland, type Tree } from "../../engine/nature";

/**
 * Woods, bushes, rocks, grass and flowers: one instanced mesh per kind (a
 * few draw calls for thousands of plants). Leaves, grass and flowers sway in
 * a shared breeze.
 */

/** Lighter devices draw every n-th tuft and flower */
const thin = <T,>(items: readonly T[]) => items.filter((_, i) => i % quality.undergrowthStride === 0);
const GRASS = thin(ALL_GRASS);
// the plaza's beds are planted to look full: a bed thinned like the meadow would be bare soil
const FLOWERS = [...thin(WILD_FLOWERS), ...BED_FLOWERS.filter((_, i) => i % Math.min(2, quality.undergrowthStride) === 0)];

/** Shared uniforms (module-level so every nature material reads the same values). */
const wind = { value: 0 };
/** Kordi's position: trees standing between the camera and Kordi turn see-through */
const kordi = { value: new THREE.Vector3() };

/**
 * A standard material whose vertices lean with the breeze (more the higher up
 * they are). With `seeThrough`, the parts that stand between the camera and
 * Kordi are dithered away, so the woods never hide you.
 */
/**
 * Height shading: `[y0, y1, low, high]` darkens the colour toward `low` at
 * local height y0 and lifts it toward `high` at y1 — fake occlusion that
 * grounds grass roots and gives canopies a sunlit crown, for one varying.
 */
type Shade = readonly [y0: number, y1: number, low: number, high: number];

function swaying(params: THREE.MeshStandardMaterialParameters, strength: number, seeThrough = false, shade?: Shade) {
  const material = new THREE.MeshStandardMaterial(params);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.uniforms.uKordi = kordi;
    if (shade) {
      const [y0, y1, low, high] = shade.map((v) => v.toFixed(3));
      shader.vertexShader = `varying float vNatureShade;\n${shader.vertexShader}`.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vNatureShade = mix(${low}, ${high}, smoothstep(${y0}, ${y1}, position.y));`,
      );
      shader.fragmentShader = `varying float vNatureShade;\n${shader.fragmentShader}`.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        diffuseColor.rgb *= vNatureShade;`,
      );
    }
    shader.vertexShader = `uniform float uWind;\nvarying vec3 vNatureWorld;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 root = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        mat4 placed = modelMatrix * instanceMatrix;
      #else
        vec2 root = vec2(0.0);
        mat4 placed = modelMatrix;
      #endif
      float gust = sin(uWind * 1.6 + root.x * 0.31 + root.y * 0.23) * 0.6 + sin(uWind * 2.7 + root.x * 0.9) * 0.25;
      float lean = max(position.y, 0.0) * ${strength.toFixed(3)};
      transformed.x += gust * lean;
      transformed.z += gust * lean * 0.45;
      vNatureWorld = (placed * vec4(transformed, 1.0)).xyz;`,
    );
    if (seeThrough) {
      shader.fragmentShader = `uniform vec3 uKordi;\nvarying vec3 vNatureWorld;\n${shader.fragmentShader}`.replace(
        "void main() {",
        `void main() {
        // Only clear what falls immediately between the camera and Kordi.
        // The old world-axis column faded much of the foreground, even when
        // its leaves didn't actually overlap the player in the image.
        vec3 head = uKordi + vec3(0.0, 0.78, 0.0);
        vec3 toCamera = cameraPosition - head;
        vec3 toLeaf = vNatureWorld - head;
        float along = dot(toLeaf, toCamera) / max(dot(toCamera, toCamera), 0.001);
        if (along > 0.0 && along < 1.0) {
          float side = length(toLeaf - toCamera * along);
          float core = mix(1.02, 0.62, along);
          float edge = 1.0 - smoothstep(core, core + 0.45, side);
          float depth = smoothstep(0.0, 0.032, along) * (1.0 - smoothstep(0.73, 0.94, along));
          float clear = edge * depth;
          // A less visible edge pattern than a repeating 2x4 checkerboard.
          float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (dither < clear) discard;
        }`,
      );
    }
  };
  material.customProgramCacheKey = () => `sway-${strength}-${seeThrough}-${shade?.join(",") ?? ""}`;
  return material;
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A few asymmetrical leaf masses, with smooth normals and a slightly uneven silhouette. */
function foliageLobe(seed: number, x: number, y: number, z: number, width: number, height: number, depth: number) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const normal = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    const px = positions.getX(i);
    const py = positions.getY(i);
    const pz = positions.getZ(i);
    const wave = 1 + 0.08 * Math.sin(px * 3.8 + py * 2.1 + seed) * Math.cos(pz * 4.2 - py * 1.7);
    positions.setXYZ(i, x + px * width * wave, y + py * height * wave, z + pz * depth * wave);
    normal.set(px / width, py / height, pz / depth).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return geometry;
}

function oakCanopy() {
  return merge([
    foliageLobe(1, -0.12, 4.03, 0, 1.48, 1.4, 1.25),
    foliageLobe(2, 0.98, 3.63, 0.35, 1.05, 1.02, 0.88),
    foliageLobe(3, -0.9, 3.48, -0.3, 0.94, 0.97, 0.81),
    foliageLobe(4, 0.24, 4.78, -0.3, 0.99, 0.94, 0.94),
    foliageLobe(5, 0.05, 3.34, 0.75, 0.91, 0.75, 0.87),
  ]);
}

function pineFoliage() {
  return merge([
    [1.62, 1.25], [1.29, 2.53], [0.92, 3.72], [0.57, 4.72],
  ].map(([width, y], layer) =>
    new THREE.LatheGeometry([
      [0, 0], [width * 0.88, 0.03], [width, 0.12],
      [width * 0.68, 0.48], [width * 0.31, 1.02], [0, 1.9 - layer * 0.17],
    ].map(([r, h]) => new THREE.Vector2(r, h)), 12)
      .rotateZ(layer % 2 ? 0.05 : -0.04).translate(layer * 0.045, y, 0)));
}

function oakBark() {
  const branch = (to: THREE.Vector3, fromHeight: number, radius: number) => {
    const from = new THREE.Vector3(0, fromHeight, 0);
    const vector = to.clone().sub(from);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vector.clone().normalize());
    return new THREE.CylinderGeometry(radius * 0.48, radius, vector.length(), 8)
      .applyQuaternion(q).translate(...from.addScaledVector(vector, 0.5).toArray());
  };
  return merge([
    new THREE.LatheGeometry([[0.4, 0], [0.38, 0.15], [0.29, 0.42], [0.25, 1.35], [0.215, 2.25], [0.15, 3.25], [0.08, 3.65]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 10),
    branch(new THREE.Vector3(0.93, 3.65, 0.32), 1.9, 0.18),
    branch(new THREE.Vector3(-0.83, 3.48, -0.3), 2.04, 0.15),
  ]);
}

function bushShape() {
  return merge([
    foliageLobe(6, 0, 0.47, 0, 0.75, 0.65, 0.65),
    foliageLobe(7, 0.54, 0.33, 0.19, 0.54, 0.48, 0.46),
    foliageLobe(8, -0.53, 0.33, -0.15, 0.52, 0.5, 0.5),
  ]);
}
function grassTuft() {
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const tall = 0.45 + ((i * 37) % 5) * 0.06;
    blades.push(
      new THREE.ConeGeometry(0.045, tall, 3)
        .translate(0, tall / 2, 0)
        .rotateZ(Math.cos(angle) * 0.35)
        .rotateX(Math.sin(angle) * 0.35)
        .translate(Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08),
    );
  }
  return merge(blades);
}

/* Palettes run dark → light, so a 0–1 tint blends smoothly between neighbours. */
const OAK_GREENS = ["#527646", "#6b9352", "#82ab61", "#a2bc72"].map((c) => new THREE.Color(c));
const BLOSSOM_PINKS = ["#ee8fae", "#f5a6bf", "#fabfd0"].map((c) => new THREE.Color(c));
const PINE_GREENS =["#476f52", "#4f7f5a", "#5d8c62"].map((c) => new THREE.Color(c));
const BUSH_GREENS = ["#587d49", "#719456", "#8dab64"].map((c) => new THREE.Color(c));
const GRASS_GREENS = ["#78a454", "#86b35f", "#9cc46b", "#a9cb79"].map((c) => new THREE.Color(c));
const ROCK_GREYS = ["#938c84", "#a39d94", "#b3ada3"].map((c) => new THREE.Color(c));
const PETALS = ["#ff8fa8", "#ffd166", "#ffffff", "#b39dff", "#ff9f6b", "#8fd3ff"].map((c) => new THREE.Color(c));
const TRUNK = new THREE.Color("#7a5a3c");

type Placed = { x: number; z: number; scale: number; turn: number; tint: number };
/** Where an instance stands: drop below the ground, lean, and stretch (multiplied into the uniform scale). */
type Pose = { sink: number; tiltX: number; tiltZ: number; sx: number; sy: number; sz: number };
type Poser = (item: Placed, i: number, out: Pose) => void;

const upright: Poser = (_, __, out) => {
  out.sink = 0;
  out.tiltX = out.tiltZ = 0;
  out.sx = out.sy = out.sz = 1;
};

function useInstances(
  ref: React.RefObject<THREE.InstancedMesh | null>,
  items: readonly Placed[],
  color?: (i: number, out: THREE.Color) => void,
  pose: Poser = upright,
) {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const tone = new THREE.Color();
    const p: Pose = { sink: 0, tiltX: 0, tiltZ: 0, sx: 1, sy: 1, sz: 1 };
    items.forEach((item, i) => {
      upright(item, i, p);
      pose(item, i, p);
      q.setFromEuler(euler.set(p.tiltX, item.turn, p.tiltZ));
      at.set(item.x, -p.sink, item.z);
      size.set(item.scale * p.sx, item.scale * p.sy, item.scale * p.sz);
      mesh.setMatrixAt(i, matrix.compose(at, q, size));
      if (color) {
        color(i, tone);
        mesh.setColorAt(i, tone);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items, color, pose]);
}

/** Blend smoothly along a palette at `t` (0–1). */
const blend = (palette: THREE.Color[], t: number, out: THREE.Color) => {
  const f = Math.min(0.999, Math.max(0, t)) * (palette.length - 1);
  const k = Math.floor(f);
  return out.copy(palette[k]).lerp(palette[Math.min(palette.length - 1, k + 1)], f - k);
};
/** A small per-instance hue/lightness wobble, so neighbours never match exactly. */
const wobble = (out: THREE.Color, i: number, salt: number, amount: number) =>
  out.offsetHSL((hash(i, salt) - 0.5) * 0.03 * amount, 0, (hash(i, salt + 1) - 0.5) * 0.08 * amount);
/** Signed jitter in −1…1 */
const jitter = (i: number, salt: number) => hash(i, salt) * 2 - 1;

const oaks = TREES.filter((t) => t.kind === "oak");
const pines = TREES.filter((t) => t.kind === "pine");
/** Deep in the woods the leaves run darker; lone trees in the open catch more light. */
const treeTone = (t: Tree) => t.tint * 0.6 + (1 - woodland(t.x, t.z)) * 0.4;
/** The oaks in blossom wear pink instead (same mesh, same material: only the instance colour differs). */
const inBlossom = new Set(BLOSSOMS);
const oakColor = (i: number, out: THREE.Color) =>
  wobble(blend(inBlossom.has(oaks[i]) ? BLOSSOM_PINKS : OAK_GREENS, treeTone(oaks[i]), out), i, 101, 1);
const pineColor = (i: number, out: THREE.Color) => wobble(blend(PINE_GREENS, treeTone(pines[i]), out), i, 103, 1);
const bushColor = (i: number, out: THREE.Color) => wobble(blend(BUSH_GREENS, BUSHES[i].tint, out), i, 105, 1);
const grassColor = (i: number, out: THREE.Color) => {
  const g = GRASS[i];
  return wobble(blend(GRASS_GREENS, g.tint * 0.7 + (1 - woodland(g.x, g.z)) * 0.3, out), i, 107, 1);
};
const rockColor = (i: number, out: THREE.Color) => wobble(blend(ROCK_GREYS, ROCKS[i].tint, out), i, 109, 0.6);
const petalColor = (i: number, out: THREE.Color) =>
  wobble(out.copy(PETALS[Math.min(PETALS.length - 1, Math.floor(FLOWERS[i].tint * PETALS.length))]), i, 111, 0.8);
const trunkColor = (i: number, out: THREE.Color) => wobble(out.copy(TRUNK), i, 113, 1.4);

/* Shapes: trunk and canopy of a tree share one pose, so they stay together. */
const treePose: Poser = (_, i, out) => {
  const wide = 1 + jitter(i, 121) * 0.08;
  out.sx = wide;
  out.sz = 1 + jitter(i, 122) * 0.08;
  out.sy = 1 + jitter(i, 123) * 0.07;
  out.tiltX = jitter(i, 124) * 0.035;
  out.tiltZ = jitter(i, 125) * 0.035;
};
const oakPose: Poser = (item, i, out) => treePose(item, i, out);
const pinePose: Poser = (item, i, out) => treePose(item, i + 5000, out);
const bushPose: Poser = (_, i, out) => {
  out.sx = 1 + jitter(i, 131) * 0.12;
  out.sz = 1 + jitter(i, 132) * 0.12;
  out.sy = 0.88 + hash(i, 133) * 0.22;
  out.sink = 0.05;
};
const rockPose: Poser = (item, i, out) => {
  out.sx = 1.1 * (1 + jitter(i, 141) * 0.12);
  out.sy = 0.7 * (1 + jitter(i, 142) * 0.12);
  out.sz = 0.9 * (1 + jitter(i, 143) * 0.12);
  out.tiltX = jitter(i, 144) * 0.22;
  out.tiltZ = jitter(i, 145) * 0.22;
  // bedded into the ground rather than resting on it
  out.sink = item.scale * 0.08;
};
const grassPose: Poser = (_, i, out) => {
  out.sy = 0.75 + hash(i, 151) * 0.55;
  out.sx = out.sz = 0.9 + hash(i, 152) * 0.25;
  out.tiltX = jitter(i, 153) * 0.14;
  out.tiltZ = jitter(i, 154) * 0.14;
};
const flowerPose: Poser = (_, i, out) => {
  out.sy = 0.8 + hash(i, 161) * 0.45;
  out.tiltX = jitter(i, 162) * 0.12;
  out.tiltZ = jitter(i, 163) * 0.12;
};

function Trees() {
  const oakTrunks = useRef<THREE.InstancedMesh>(null);
  const oakLeaves = useRef<THREE.InstancedMesh>(null);
  const pineTrunks = useRef<THREE.InstancedMesh>(null);
  const pineLeaves = useRef<THREE.InstancedMesh>(null);
  const assets = useMemo(
    () => ({
      oakTrunk: oakBark(),
      oakCanopy: oakCanopy(),
      pineTrunk: new THREE.CylinderGeometry(0.18, 0.3, 1.8, 7).translate(0, 0.9, 0),
      pineFoliage: pineFoliage(),
      bark: swaying({ roughness: 0.9 }, 0, true, [0, 2.4, 0.72, 1]),
      leaves: swaying({ roughness: 0.82 }, 0.012, true, [2.4, 5.4, 0.78, 1.1]),
      needles: swaying({ roughness: 0.87 }, 0.008, true, [1.2, 6, 0.75, 1.1]),
    }),
    [],
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  useInstances(oakTrunks, oaks, trunkColor, oakPose);
  useInstances(oakLeaves, oaks, oakColor, oakPose);
  useInstances(pineTrunks, pines, trunkColor, pinePose);
  useInstances(pineLeaves, pines, pineColor, pinePose);
  return (
    <group>
      <instancedMesh ref={oakTrunks} args={[assets.oakTrunk, assets.bark, oaks.length]} castShadow receiveShadow />
      <instancedMesh ref={oakLeaves} args={[assets.oakCanopy, assets.leaves, oaks.length]} castShadow receiveShadow />
      <instancedMesh ref={pineTrunks} args={[assets.pineTrunk, assets.bark, pines.length]} castShadow receiveShadow />
      <instancedMesh ref={pineLeaves} args={[assets.pineFoliage, assets.needles, pines.length]} castShadow receiveShadow />
    </group>
  );
}

function Undergrowth() {
  const bushes = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);
  const grass = useRef<THREE.InstancedMesh>(null);
  const stems = useRef<THREE.InstancedMesh>(null);
  const petals = useRef<THREE.InstancedMesh>(null);
  const assets = useMemo(
    () => ({
      bush: bushShape(),
      rock: new THREE.DodecahedronGeometry(1, 0).translate(0, 0.35, 0),
      tuft: grassTuft(),
      stem: new THREE.CylinderGeometry(0.018, 0.022, 0.55, 4).translate(0, 0.275, 0),
      bloom: new THREE.IcosahedronGeometry(0.11, 0).scale(1, 0.6, 1).translate(0, 0.57, 0),
      bushMaterial: swaying({ roughness: 0.87 }, 0.03, false, [0, 1, 0.74, 1.08]),
      rockMaterial: swaying({ roughness: 0.95, flatShading: true }, 0, false, [0, 0.9, 0.8, 1.05]),
      // roots only a little darker than the painted ground they grow from, so a tuft reads as
      // part of the lawn rather than a dark weed on it
      grassMaterial: swaying({ roughness: 0.9 }, 0.22, false, [0, 0.55, 0.8, 1.12]),
      stemMaterial: swaying({ color: "#6f9f52", roughness: 0.9 }, 0.2),
      petalMaterial: swaying({ roughness: 0.6, emissive: "#222222" }, 0.2),
    }),
    [],
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  useInstances(bushes, BUSHES, bushColor, bushPose);
  useInstances(rocks, ROCKS, rockColor, rockPose);
  useInstances(grass, GRASS, grassColor, grassPose);
  useInstances(stems, FLOWERS, undefined, flowerPose);
  useInstances(petals, FLOWERS, petalColor, flowerPose);
  return (
    <group>
      <instancedMesh ref={bushes} args={[assets.bush, assets.bushMaterial, BUSHES.length]} castShadow receiveShadow />
      <instancedMesh ref={rocks} args={[assets.rock, assets.rockMaterial, ROCKS.length]} castShadow receiveShadow />
      <instancedMesh ref={grass} args={[assets.tuft, assets.grassMaterial, GRASS.length]} receiveShadow />
      <instancedMesh ref={stems} args={[assets.stem, assets.stemMaterial, FLOWERS.length]} />
      <instancedMesh ref={petals} args={[assets.bloom, assets.petalMaterial, FLOWERS.length]} />
    </group>
  );
}

export const NatureScene = memo(function NatureScene({ player }: { player: THREE.Vector3 }) {
  useFrame(({ clock }) => {
    wind.value = clock.getElapsedTime();
    kordi.value.copy(player);
  });
  return (
    <group>
      <Trees />
      <Undergrowth />
    </group>
  );
});
