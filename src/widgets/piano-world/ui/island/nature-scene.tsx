"use client";

import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { intersectsScenery } from "../frame/scenery";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { quality } from "../quality";
import { useWorldMotion } from "../hooks/use-world-motion";
import { weatherAt, worldNow } from "../../world-clock";
import { makeSceneMeshesHook } from "../scene-mesh-kit";
import { blocksFishingSight, FishingSightContext } from "../neon-fishing/fishing-sight";
import { flowerPetals, flowerStem, grassTuft, shrubSprigs } from "./ground-plants";
import { useHallFallsMeshes, type HallFallsMeshes } from "./hall-falls-assets";
import { fillMeadow, MeadowView, type PlantInstance } from "./meadow-view";
import { excludeFromWaterReflection } from "./water-reflection";
import { weatheredStone } from "./weathered-stone";
import { hash } from "../../engine/island";
import { HALL_AQUARIUM } from "../../engine/hall-aquarium";
import { spatialBatches } from "../../engine/spatial-batches";
import { BED_FLOWERS, BLOSSOMS, BUSHES, GRASS as ALL_GRASS, WILD_FLOWERS, ROCKS, TREES, woodland, type Tree } from "../../engine/nature";

/**
 * Trees use spatial batches for shadows and reflections. Small plants share
 * a few visible instance lists that only change when the camera moves.
 */

/** Lighter devices draw every n-th tuft and flower */
const thin = <T,>(items: readonly T[]) => items.filter((_, i) => i % quality.undergrowthStride === 0);
const GRASS = thin(ALL_GRASS);
// the plaza's beds are planted to look full: a bed thinned like the meadow would be bare soil
const FLOWERS = [...thin(WILD_FLOWERS), ...BED_FLOWERS.filter((_, i) => i % Math.min(2, quality.undergrowthStride) === 0)];

/** Shared uniforms (module-level so every nature material reads the same values). */
const wind = { value: 0 };
const windStrength = { value: 1 };

/**
 * Height shading: `[y0, y1, low, high]` darkens the colour toward `low` at
 * local height y0 and lifts it toward `high` at y1 — fake occlusion that
 * grounds grass roots and gives canopies a sunlit crown, for one varying.
 */
type Shade = readonly [y0: number, y1: number, low: number, high: number];

function swaying(params: THREE.MeshStandardMaterialParameters, strength: number, shade?: Shade) {
  const material = new THREE.MeshStandardMaterial(params);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.uniforms.uWindStrength = windStrength;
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
    shader.vertexShader = `uniform float uWind, uWindStrength;\n${shader.vertexShader}`.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 root = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
      #else
        vec2 root = vec2(0.0);
      #endif
      float gust = sin(uWind * 1.6 + root.x * 0.31 + root.y * 0.23) * 0.6 + sin(uWind * 2.7 + root.x * 0.9) * 0.25;
      float lean = max(position.y, 0.0) * ${strength.toFixed(3)} * uWindStrength;
      transformed.x += gust * lean;
      transformed.z += gust * lean * 0.45;`,
    );
  };
  material.customProgramCacheKey = () => `sway-${strength}-${shade?.join(",") ?? ""}`;
  return material;
}

function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** The first and last samples are poles. Each intermediate ring shares normals around its seam. */
function ringSurface(
  sides: number, rings: number,
  point: (row: number, angle: number) => [x: number, y: number, z: number, light: number],
) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let previous = 0;
  for (let row = 0; row < rings; row++) {
    const start = positions.length / 3;
    const count = row === 0 || row === rings - 1 ? 1 : sides;
    for (let side = 0; side < count; side++) {
      const [x, y, z, light] = point(row, side * Math.PI * 2 / sides);
      positions.push(x, y, z);
      colors.push(light, light, light);
    }
    if (row > 0) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        if (row === 1) indices.push(previous, start + side, start + next);
        else if (row === rings - 1) indices.push(start, previous + next, previous + side);
        else indices.push(previous + side, start + side, previous + next, previous + next, start + side, start + next);
      }
    }
    previous = start;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function oakCanopy() {
  // A broad spreading crown, with scalloped lower edges and a higher, off-centre leader.
  const crown = [
    [-0.18, 4.06, 0.00, 1.22, 1.05, 1.12],
    [0.94, 3.61, 0.25, 1.08, 0.80, 0.89],
    [-0.90, 3.52, -0.32, 1.00, 0.77, 0.87],
    [0.21, 4.72, -0.28, 1.10, 0.85, 0.97],
    [-0.36, 3.61, 0.77, 0.89, 0.65, 0.80],
    [0.51, 3.89, -0.83, 0.81, 0.72, 0.69],
  ];
  // Local height, radius, amount of scalloping.
  const tufts = quality.tier === "high" ? 5 : 4;
  const profile = [[-0.92, 0, 0], [-0.57, 0.74, 1], [-0.04, 0.97, 0.94],
    [0.50, 0.82, 0.63], [0.86, 0.49, 0.32], [1, 0, 0]];
  return merge(crown.map(([x, y, z, width, height, depth], lobe) =>
    ringSurface(tufts * 3, profile.length, (row, angle) => {
      const [h, radius, relief] = profile[row];
      const tuft = 0.65 * Math.cos(tufts * angle + lobe + h * 0.8) + 0.35 * Math.sin(3 * angle - lobe);
      const r = radius * (1 + 0.19 * tuft * relief);
      const light = 0.92 + 0.12 * h + 0.085 * tuft * relief + 0.035 * Math.sin(lobe * 2);
      return [x + width * (r * Math.cos(angle) + h * 0.09),
        y + height * (h - tuft * relief * 0.16), z + depth * r * Math.sin(angle), light];
    })));
}

function pineFoliage() {
  const tiers = [[1.62, 1.51, 1.92], [1.34, 2.67, 1.67], [1.01, 3.66, 1.44], [0.70, 4.56, 1.52]];
  // Successive skirts wrap past the bark. The tips of each bough reach out and down.
  const boughs = quality.tier === "high" ? 7 : 5;
  const profile = [[0, -0.07, 0], [0.72, -0.03, 0.9], [0.95, 0.09, 1],
    [0.65, 0.34, 0.74], [0.30, 0.66, 0.26], [0, 1, 0]];
  return merge(tiers.map(([width, base, height], tier) =>
    ringSurface(boughs * 3, profile.length, (row, angle) => {
      const [radius, h, relief] = profile[row];
      const bough = 0.74 * Math.cos(boughs * angle + tier * 2.3) + 0.26 * Math.sin(3 * angle + tier);
      const r = width * radius * (1 + relief * (bough * 0.22 + Math.cos(angle + tier) * 0.07));
      return [r * Math.cos(angle) + tier * 0.035 + h * 0.09,
        base + height * h - width * relief * (0.20 * bough + 0.06 * Math.sin(angle)),
        r * Math.sin(angle), (row < 2 ? 0.70 : 0.96) + 0.09 * bough * relief + 0.08 * h];
    })));
}

type BarkRing = [x: number, y: number, z: number, radius: number];

function limb(path: BarkRing[], sides: number) {
  return ringSurface(sides, path.length + 2, (row, angle) => {
    const [x, y, z, radius] = path[Math.max(0, Math.min(row - 1, path.length - 1))];
    if (row === 0 || row === path.length + 1) return [x, y, z, 0.92];
    const flute = 0.58 * Math.cos(3 * angle + y * 0.32) + 0.42 * Math.sin(5 * angle - y * 0.28);
    const r = radius * (1 + flute * (y < 0.4 ? 0.21 : 0.10));
    return [x + r * Math.cos(angle), y, z + r * Math.sin(angle), 0.92 + flute * 0.09];
  });
}

function oakBark() {
  return merge([
    limb([[0, -0.05, 0, 0.40], [0, 0.18, 0, 0.34], [0.04, 0.63, -0.02, 0.26],
      [0.10, 1.35, 0.04, 0.23], [-0.07, 2.05, 0.08, 0.20], [-0.15, 2.82, 0, 0.15],
      [0.13, 3.46, -0.08, 0.12], [0.23, 4.23, -0.19, 0.07]], 12),
    limb([[0.01, 1.72, 0.06, 0.16], [0.29, 2.16, 0.10, 0.15], [0.73, 2.52, 0.19, 0.12],
      [0.93, 2.95, 0.28, 0.09], [1.10, 3.5, 0.31, 0.05]], 8),
    limb([[-0.13, 2.25, 0.05, 0.15], [-0.47, 2.56, -0.08, 0.13],
      [-0.86, 2.79, -0.17, 0.10], [-1.06, 3.45, -0.32, 0.05]], 8),
    limb([[-0.15, 2.65, 0.04, 0.12], [-0.26, 2.95, 0.49, 0.10], [-0.41, 3.56, 0.89, 0.04]], 7),
  ]);
}

function pineBark() {
  return limb([[0, -0.04, 0, 0.30], [0, 0.19, 0, 0.27], [-0.04, 0.62, 0, 0.22],
    [0.04, 1.54, -0.02, 0.17], [0.07, 2.62, 0, 0.11], [0.11, 4.74, 0, 0.04]], 10);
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

/** Pose and colour depend on the planting index, never on camera order. */
function plantInstances(items: readonly Placed[], tint: (i: number, out: THREE.Color) => void, pose: Poser): PlantInstance[] {
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const at = new THREE.Vector3(), size = new THREE.Vector3();
  const p: Pose = { sink: 0, tiltX: 0, tiltZ: 0, sx: 1, sy: 1, sz: 1 };
  return items.map((item, i) => {
    upright(item, i, p);
    pose(item, i, p);
    q.setFromEuler(euler.set(p.tiltX, item.turn, p.tiltZ));
    at.set(item.x, -p.sink, item.z);
    size.set(item.scale * p.sx, item.scale * p.sy, item.scale * p.sz);
    const color = new THREE.Color();
    tint(i, color);
    return { centre: new THREE.Vector3(item.x, .45, item.z), matrix: new THREE.Matrix4().compose(at, q, size), color };
  });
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
  out.sink = -item.scale * 0.21;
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

const TREE_MESHES = [
  "Oak_Bark", "Oak_Canopy", "Oak_Canopy_Low", "Pine_Bark", "Pine_Canopy", "Pine_Canopy_Low",
] as const;
const useTreeMeshes = makeSceneMeshesHook("hall-trees.glb", TREE_MESHES, ["color"]);

function TreeStand({ items, color, pose, low, high, bark, canopy, inspect }: {
  items: readonly Tree[];
  color: (index: number, out: THREE.Color) => void;
  pose: Poser;
  low: readonly [THREE.BufferGeometry, THREE.BufferGeometry];
  high?: readonly [THREE.BufferGeometry, THREE.BufferGeometry];
  bark: THREE.Material;
  canopy: THREE.Material;
  inspect: boolean;
}) {
  const camera = useThree((state) => state.camera);
  const sight = useContext(FishingSightContext);
  const occlusion = useRef({ sampledAt: -Infinity, active: false, hit: new THREE.Vector3() });
  const view = useMemo(() => new MeadowView(), []);
  const [lowTrunk, lowLeaf] = low;
  const [highTrunk, highLeaf] = high ?? [];
  const batches = useMemo(() => {
    const localBounds = new THREE.Box3();
    for (const geometry of [lowTrunk, lowLeaf, highTrunk, highLeaf]) {
      if (!geometry) continue;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      localBounds.union(geometry.boundingBox!);
    }
    const tone = new THREE.Color();
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, "YXZ");
    const at = new THREE.Vector3(), size = new THREE.Vector3();
    const p: Pose = { sink: 0, tiltX: 0, tiltZ: 0, sx: 1, sy: 1, sz: 1 };
    return spatialBatches(items, 28).map(({ key, items, indices }) => {
      const cells = items.map((item, localIndex) => {
        const i = indices[localIndex];
        upright(item, i, p);
        pose(item, i, p);
        q.setFromEuler(euler.set(p.tiltX, item.turn, p.tiltZ));
        at.set(item.x, -p.sink, item.z);
        size.set(item.scale * p.sx, item.scale * p.sy, item.scale * p.sz);
        const matrix = new THREE.Matrix4().compose(at, q, size);
        const treeBounds = localBounds.clone().applyMatrix4(matrix).expandByScalar(0.28);
        color(i, tone);
        const leaf = tone.clone();
        trunkColor(i, tone);
        return { matrix, leaf, trunk: tone.clone(), x: item.x, z: item.z, bounds: treeBounds, hidden: false, level: -1 };
      });
      return {
        key,
        cells,
        nearBounds: new THREE.Box3(),
        farBounds: new THREE.Box3(),
        meshes: Array.from({ length: 4 }, () => ({ current: null as THREE.InstancedMesh | null })),
      };
    });
  }, [items, color, pose, lowTrunk, lowLeaf, highTrunk, highLeaf]);

  const detailed = Boolean(highTrunk && highLeaf);
  const shortRange = !inspect && quality.tier === "minimal";
  const update = ({ x, z }: THREE.Vector3Like) => {
    const range = quality.tier === "high" ? 35 : 25;
    for (const { cells, nearBounds, farBounds, meshes } of batches) {
      const farA = meshes[0].current, farB = meshes[1].current;
      const nearA = meshes[2].current, nearB = meshes[3].current;
      if (!farA || !farB) continue;
      // Offscreen trees still cast shadows and appear in the water. Keep
      // their light versions beyond a buffer around the visible crowns.
      let changed = false;
      for (const item of cells) {
        const distance = (item.x - x) ** 2 + (item.z - z) ** 2;
        const visible = !item.hidden && (!shortRange || distance <= 68 ** 2);
        const detailedTree = nearA && nearB && distance < range ** 2 && (inspect || view.frustum.intersectsBox(item.bounds));
        const level = !visible ? 0 : detailedTree ? 2 : 1;
        if (level !== item.level) {
          changed = true;
          item.level = level;
        }
      }
      if (!changed) continue;
      // A far tree on the other side of a cell shouldn't keep the entire
      // detailed batch in the camera, shadow map or reflection.
      nearBounds.makeEmpty();
      farBounds.makeEmpty();
      let nearCount = 0, farCount = 0;
      for (const item of cells) {
        if (!item.level) continue;
        const near = item.level === 2;
        const trunk = near ? nearA! : farA, leaf = near ? nearB! : farB;
        (near ? nearBounds : farBounds).union(item.bounds);
        const i = near ? nearCount++ : farCount++;
        trunk.setMatrixAt(i, item.matrix);
        leaf.setMatrixAt(i, item.matrix);
        trunk.setColorAt(i, item.trunk);
        leaf.setColorAt(i, item.leaf);
      }
      farA.count = farB.count = farCount;
      if (nearA && nearB) nearA.count = nearB.count = nearCount;
      for (const ref of meshes) {
        const mesh = ref.current;
        if (!mesh) continue;
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        const bounds = mesh === nearA || mesh === nearB ? nearBounds : farBounds;
        mesh.boundingBox = (mesh.boundingBox ?? new THREE.Box3()).copy(bounds).expandByScalar(.5);
        mesh.boundingSphere = bounds.getBoundingSphere(mesh.boundingSphere ?? new THREE.Sphere());
        mesh.boundingSphere.radius += .5; // allow for the wind shader
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  };
  useLayoutEffect(() => {
    view.refresh(camera, 6);
    update(camera.position);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, batches, shortRange, inspect, view]);
  useFrame(({ camera, clock }) => {
    const occluder = occlusion.current;
    const fishing = !inspect && !!sight?.active;
    const time = clock.elapsedTime;
    let hiddenChanged = false;
    if (fishing !== occluder.active || (fishing && time - occluder.sampledAt >= 0.075)) {
      occluder.sampledAt = time;
      occluder.active = fishing;
      // Skip only trees on the finite camera-to-angler or camera-to-float lines.
      // Physics keeps the trees solid. The normal batches restore them when fishing ends.
      for (const { cells } of batches) {
        for (const tree of cells) {
          const hidden = fishing && sight ? blocksFishingSight(sight, tree.bounds, occluder.hit) : false;
          if (hidden === tree.hidden) continue;
          tree.hidden = hidden;
          hiddenChanged = true;
        }
      }
    }
    if (((detailed || shortRange) && view.refresh(camera, 6)) || hiddenChanged) {
      update(camera.position);
    }
  });

  return batches.map(({ key, cells, meshes }) => (
    <group key={key}>
      <instancedMesh intersectsFrustum={intersectsScenery} ref={meshes[0]} args={[lowTrunk, bark, cells.length]} castShadow receiveShadow />
      <instancedMesh intersectsFrustum={intersectsScenery} ref={meshes[1]} args={[lowLeaf, canopy, cells.length]} castShadow receiveShadow />
      {highTrunk && highLeaf && <>
        <instancedMesh intersectsFrustum={intersectsScenery} ref={meshes[2]} name="detailed-tree-bark" args={[highTrunk, bark, cells.length]} castShadow receiveShadow />
        <instancedMesh intersectsFrustum={intersectsScenery} ref={meshes[3]} name="detailed-tree-canopy" args={[highLeaf, canopy, cells.length]} castShadow receiveShadow />
      </>}
    </group>
  ));
}

function Trees({ inspect }: { inspect: boolean }) {
  const models = useTreeMeshes();
  const detailed = inspect || quality.tier !== "minimal" ? models : null;
  const assets = useMemo(
    () => ({
      oakTrunk: oakBark(),
      oakCanopy: oakCanopy(),
      pineTrunk: pineBark(),
      pineFoliage: pineFoliage(),
      bark: swaying({ roughness: 0.9, vertexColors: true }, 0, [0, 2.4, 0.72, 1]),
      leaves: swaying({ side: THREE.DoubleSide, roughness: 0.82, vertexColors: true }, 0.012, [2.4, 5.4, 0.78, 1.1]),
      needles: swaying({ side: THREE.DoubleSide, roughness: 0.87, vertexColors: true }, 0.008, [1.2, 6, 0.75, 1.1]),
    }),
    [],
  );
  useEffect(() => () => Object.values(assets).forEach((asset) => asset.dispose()), [assets]);
  return (
    <group name={models ? "Blender trees" : "Fallback trees"}>
      <TreeStand inspect={inspect} items={oaks} color={oakColor} pose={oakPose} low={[assets.oakTrunk, models?.Oak_Canopy_Low ?? assets.oakCanopy]}
        high={detailed ? [detailed.Oak_Bark, detailed.Oak_Canopy] : undefined} bark={assets.bark} canopy={assets.leaves} />
      <TreeStand inspect={inspect} items={pines} color={pineColor} pose={pinePose} low={[assets.pineTrunk, models?.Pine_Canopy_Low ?? assets.pineFoliage]}
        high={detailed ? [detailed.Pine_Bark, detailed.Pine_Canopy] : undefined} bark={assets.bark} canopy={assets.needles} />
    </group>
  );
}

// Clear the cabinet and its shelf after posing, so the other plants keep their seeds.
function outsideCabinet({ centre }: PlantInstance) {
  return Math.abs(centre.x - HALL_AQUARIUM.x) > HALL_AQUARIUM.width / 2 + .35 ||
    Math.abs(centre.z - HALL_AQUARIUM.z) > HALL_AQUARIUM.depth / 2 + .55;
}

function Undergrowth({ inspect }: { inspect: boolean }) {
  const models = useHallFallsMeshes();
  const instances = useMemo(() => ({
    grass: plantInstances(GRASS, grassColor, grassPose).filter(outsideCabinet),
    bushes: plantInstances(BUSHES, bushColor, bushPose),
    flowers: plantInstances(FLOWERS, petalColor, flowerPose).filter(outsideCabinet),
    rocks: plantInstances(ROCKS, rockColor, rockPose),
  }), []);
  return <UndergrowthBatch key={`${models ? "blender" : "fallback"}-${inspect}`} models={models} instances={instances} inspect={inspect} />;
}

function UndergrowthBatch({ models, instances, inspect }: {
  models: HallFallsMeshes | null;
  instances: Record<"grass" | "bushes" | "flowers" | "rocks", PlantInstance[]>;
  inspect: boolean;
}) {
  const grass = useRef<THREE.InstancedMesh>(null);
  const bushes = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);
  const stems = useRef<THREE.InstancedMesh>(null);
  const petals = useRef<THREE.InstancedMesh>(null);
  const plants = useMemo(() => {
    const high = quality.tier === "high";
    return models ? {
      bush: high ? models.Bramble : models.Bramble_Low,
      rock: models.Slate_Boulder,
      tuft: high ? models.Meadow_Grass : models.Meadow_Grass_Low,
    } : { bush: shrubSprigs(high), rock: weatheredStone(3), tuft: grassTuft(high) };
  }, [models]);
  useEffect(() => {
    if (!models) return () => Object.values(plants).forEach((g) => g.dispose());
  }, [models, plants]);
  const assets = useMemo(
    () => ({
      stem: flowerStem(),
      bloom: flowerPetals(),
      bushMaterial: swaying({ roughness: 0.87, vertexColors: true, side: THREE.DoubleSide }, 0.03, [0, 1, 0.74, 1.08]),
      rockMaterial: swaying({ roughness: 0.95, vertexColors: true }, 0, [0, 0.9, 0.8, 1.05]),
      // roots only a little darker than the painted ground they grow from, so a tuft reads as
      // part of the lawn rather than a dark weed on it
      grassMaterial: swaying({ roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }, 0.16, [0, 0.50, 0.91, 1.15]),
      stemMaterial: swaying({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }, 0.2),
      petalMaterial: swaying({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: "#222222" }, 0.2),
    }),
    [],
  );
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets]);
  const view = useMemo(() => new MeadowView(), []);
  useLayoutEffect(() => {
    // Fishing raycasts rely on the full, stable rock list, even outside the shot.
    fillMeadow(instances.rocks, null, rocks.current!);
    rocks.current!.computeBoundingSphere();
    if (inspect) {
      fillMeadow(instances.grass, null, grass.current!);
      fillMeadow(instances.flowers, null, petals.current!, stems.current!);
      fillMeadow(instances.bushes, null, bushes.current!);
    } else {
      // The mirror can render before the first main-camera update.
      bushes.current!.visible = false;
    }
  }, [instances, inspect]);
  useFrame(({ camera }) => {
    if (inspect || !view.refresh(camera, 3)) return;
    fillMeadow(instances.grass, view.frustum, grass.current!);
    fillMeadow(instances.flowers, view.frustum, petals.current!, stems.current!);
    // Leave space for bushes just beyond the image to cast shadows onto it.
    view.expand(4);
    fillMeadow(instances.bushes, view.frustum, bushes.current!);
  });
  return (
    <group name={models ? "Blender meadow and shrubs" : "Fallback meadow and shrubs"}>
      <instancedMesh ref={bushes} args={[plants.bush, assets.bushMaterial, instances.bushes.length]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh name="nature-rocks" ref={rocks} args={[plants.rock, assets.rockMaterial, ROCKS.length]} castShadow receiveShadow />
      <group ref={excludeFromWaterReflection}>
        <instancedMesh ref={grass} args={[plants.tuft, assets.grassMaterial, instances.grass.length]} frustumCulled={false} receiveShadow />
        <instancedMesh ref={stems} args={[assets.stem, assets.stemMaterial, instances.flowers.length]} frustumCulled={false} />
        <instancedMesh ref={petals} args={[assets.bloom, assets.petalMaterial, instances.flowers.length]} frustumCulled={false} />
      </group>
    </group>
  );
}

export const NatureScene = memo(function NatureScene({ inspect = false }: { inspect?: boolean }) {
  const reduced = useWorldMotion();
  useFrame(({ clock }, delta) => {
    wind.value = clock.getElapsedTime();
    const weather = weatherAt(worldNow());
    const strength = weather === "wind" ? 1.85 : weather === "rain" ? 1.28 : .86;
    windStrength.value = reduced.matches ? 0 : THREE.MathUtils.damp(windStrength.value, strength, 2, delta);
  });
  return (
    <group>
      <Trees inspect={inspect} />
      <Undergrowth inspect={inspect} />
    </group>
  );
});
