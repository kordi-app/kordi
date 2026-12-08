"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { ISLAND_BOUNDS, STREAM, hash, streamBankX } from "../../engine/island";
import { TREES, woodland } from "../../engine/nature";
import { HALL_FRONT_PIER } from "../../engine/hall-pier";
import { SEA, STREAM_LEVEL, STREAM_ROCKS } from "../../engine/water";
import { quality } from "../quality";
import { CREEK_BOULDER_PARTS, CREEK_COBBLE_PARTS, useHallFallsMeshes, type HallFallsMeshes } from "./hall-falls-assets";
import { atPianoShore, COAST_ROCKS, COAST_ROCK_STRIDE, PIANO_REEFS, reefPose, shoreRockModel, shoreRockPose, type CoastRock } from "./coast-rocks";
import { mergeParts, paint } from "./shared";

/**
 * Small things that finish the landscape's edges, none of them solid: stones
 * and reeds along the stream's banks (so the water doesn't end on a ruled
 * line), pebbles, shells and driftwood on the beach, rocks in the surf, and
 * mushrooms at the feet of the woodland trees.
 *
 * Everything is vertex-coloured and merged into a few meshes by longitude.
 * The front surf rocks are batched separately to keep their authored normals.
 */

const BAND = 50;
/** The CPU renderer keeps every n-th piece */
const STRIDE = quality.tier === "minimal" ? 3 : 1;

const STONES = ["#a39d94", "#b3ada3", "#938c84", "#c2bbae", "#aaa69b"];
const PEBBLES = ["#cfc6b4", "#b9b1a2", "#dcd3bf", "#a8a297", "#e6dccb"];
const SHELLS = ["#ffe3e0", "#fff6ee", "#f7cfc9", "#f3e0c8"];
const REEDS = ["#7fa85a", "#8fb765", "#73994f"];
const CATTAIL = "#7a5a3c";
const DRIFTWOOD = "#b89b78";
const SEA_ROCKS = ["#8d8a86", "#9a9690", "#7f7c79"];
const PIANO_SURF_TONES = ["#d9d7d0", "#cfd4d0", "#d6d4ca"];
const CAPS = ["#e0604f", "#d9a066", "#e8785c"];
const STEM = "#f3ead8";

type Parts = { x: number; geometry: THREE.BufferGeometry; smooth?: boolean; fishingObstacle?: boolean }[];

/** Signed distance to a rounded rectangle centred on (0, cz): negative inside */
function roundBox(x: number, z: number, halfX: number, z0: number, z1: number, r: number) {
  const qx = Math.abs(x) - halfX + r;
  const qz = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}
/** …to the beach's outer edge, where the sea begins (the same shape ground.tsx gives the water) */
const toSea = (x: number, z: number) => roundBox(x, z, ISLAND_BOUNDS.x + 9, ISLAND_BOUNDS.zMin - 9, ISLAND_BOUNDS.zMax + 9, 22);

/** Bake an authored part into the scenery batch without changing the cached geometry. */
function bakePart(source: THREE.BufferGeometry, color: string, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, yaw: number) {
  const geometry = source.clone();
  // Keep a common UV attribute even on meshes that do not sample textures.
  for (const key of Object.keys(geometry.attributes)) {
    if (!["position", "normal", "color", "uv"].includes(key)) geometry.deleteAttribute(key);
  }
  if (!geometry.hasAttribute("uv")) {
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 2), 2));
  }
  const colors = geometry.getAttribute("color");
  const tint = new THREE.Color(color);
  const rgb = new Float32Array(colors.count * 3);
  for (let i = 0; i < colors.count; i++) {
    rgb[i * 3] = colors.getX(i) * tint.r;
    rgb[i * 3 + 1] = colors.getY(i) * tint.g;
    rgb[i * 3 + 2] = colors.getZ(i) * tint.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  return geometry.scale(sx, sy, sz).rotateY(yaw).translate(x, y, z);
}

function stone(x: number, y: number, z: number, size: number, n: number, colours: string[], source?: THREE.BufferGeometry) {
  const color = colours[Math.floor(hash(n, 305) * colours.length)];
  const scale: [number, number, number] = [1 + hash(n, 301) * 0.4, 0.5 + hash(n, 302) * 0.25, 0.85 + hash(n, 303) * 0.3];
  const yaw = hash(n, 304) * 6.28;
  if (source) return bakePart(source, color, x, y + size * 0.12, z, scale[0]*size, scale[1]*size, scale[2]*size, yaw);
  return paint(new THREE.DodecahedronGeometry(size, 0)
    .scale(...scale).rotateY(yaw).translate(x, y + size * 0.12, z), color);
}

/** Water-worn stones have a broad crown, a dark damp base and a slight lean to one side. */
function riverStone(x: number, z: number, size: number, seed: number, boulder = false, models?: HallFallsMeshes | null) {
  if (models) {
    const choices = boulder ? CREEK_BOULDER_PARTS : CREEK_COBBLE_PARTS;
    const source = models[choices[seed % choices.length]];
    // Water-worn cobbles are naturally low; shift the tiny wet edge stones just above the waterline.
    const spread = boulder ? 1 : 1.17;
    const vertical = boulder ? 0.93 : 0.69;
    return bakePart(source, boulder ? "#f3eee2" : "#e6e1d4", x, STREAM_LEVEL + size * (boulder ? 0.12 : 0.18), z,
      size * spread, size * vertical, size * 0.94, hash(seed, 304) * Math.PI * 2);
  }
  const geometry = new THREE.IcosahedronGeometry(1, boulder ? 2 : 1);
  const positions = geometry.getAttribute("position");
  const colour = new THREE.Color(STONES[seed % STONES.length]);
  const colors = new Float32Array(positions.count * 3);
  const lean = (hash(seed, 303) - 0.5) * 0.38;
  const yaw = hash(seed, 304) * Math.PI * 2;
  for (let i = 0; i < positions.count; i++) {
    const px = positions.getX(i), py = positions.getY(i), pz = positions.getZ(i);
    const swell = 1 + 0.09 * px * pz + lean * py;
    positions.setXYZ(i, px * swell, py + 0.10 * px * pz, pz + 0.12 * px * py);
    const dry = THREE.MathUtils.smoothstep(py, -0.03, 0.43);
    const grain = 0.94 + 0.06 * Math.sin(4 * px + pz * 3 + seed);
    const value = (0.46 + 0.54 * dry) * grain;
    colors.set([colour.r * value, colour.g * value, colour.b * value], i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry.scale(size * (boulder ? 1 : 1.22), size * (boulder ? 0.70 : 0.44), size * 0.87)
    .rotateY(yaw).translate(x, STREAM_LEVEL + size * 0.10, z);
}

export function buildStreamStones(models: HallFallsMeshes | null) {
  const stones: THREE.BufferGeometry[] = [];
  STREAM_ROCKS.forEach((rock, i) => {
    stones.push(riverStone(rock.x, rock.z, rock.r, i, true, models));
    stones.push(riverStone(rock.x + rock.r * 0.9, rock.z + rock.r * 0.55, rock.r * 0.45, i + 40, false, models));
  });
  for (const side of [-1, 1]) {
    let group = side < 0 ? 0 : 100;
    for (let z = STREAM.zMin + 3; z < STREAM.zMax - 3; z += 3 + hash(group, 311) * 4.5) {
      group++;
      const count = STRIDE === 1 ? 3 + Math.floor(hash(group, 312) * 4) : 3;
      for (let i = 0; i < count; i++) {
        const seed = group * 8 + i;
        const bankZ = z + (hash(seed, 313) - 0.5) * 2.5;
        if (Math.abs(bankZ) < 2.8) continue;
        const x = streamBankX(bankZ, side) + side * (hash(seed, 314) - 0.38) * 0.85;
        const size = i === 0 ? 0.28 + hash(seed, 315) * 0.24 : 0.08 + hash(seed, 316) ** 2 * 0.24;
        stones.push(riverStone(x, bankZ, size, seed, false, models));
      }
    }
  }
  return mergeParts(stones);
}

function streamReeds(parts: Parts) {
  let n = 0;
  for (const side of [-1, 1]) {
    // reeds standing in the shallows, a cattail or two among them
    for (let z = STREAM.zMin + 6; z < STREAM.zMax - 4; z += 4 + hash(n, 314) * 7) {
      n++;
      if (Math.abs(z) < 4.2 || n % STRIDE !== 0) continue;
      const cx = streamBankX(z, side) - side * (0.35 + hash(n, 315) * 0.3);
      const blades = 5 + Math.floor(hash(n, 316) * 4);
      for (let b = 0; b < blades; b++) {
        const k = n * 16 + b;
        const tall = 0.7 + hash(k, 317) * 0.7;
        const x = cx + (hash(k, 318) - 0.5) * 0.5;
        const bz = z + (hash(k, 319) - 0.5) * 1.3;
        parts.push({
          x,
          geometry: paint(
            new THREE.ConeGeometry(0.04, tall, 4)
              .translate(0, tall / 2, 0)
              .rotateZ((hash(k, 320) - 0.5) * 0.35)
              .rotateX((hash(k, 321) - 0.5) * 0.35)
              .translate(x, 0, bz),
            REEDS[k % REEDS.length],
          ),
        });
        if (b < 2) {
          const stalk = tall + 0.25;
          parts.push({ x, geometry: paint(new THREE.CylinderGeometry(0.014, 0.018, stalk, 4).translate(x + 0.12, stalk / 2, bz + 0.1), REEDS[0]) });
          parts.push({ x, geometry: paint(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 6).translate(x + 0.12, stalk - 0.08, bz + 0.1), CATTAIL) });
        }
      }
    }
  }
}

/** A five-armed star lying flat */
function starfish(x: number, z: number, n: number) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const r = k % 2 === 0 ? 0.26 : 0.1;
    if (k === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return paint(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(hash(n, 331) * 6.28).translate(x, 0.02, z), "#f2946b");
}

function surfrock(parts: Parts, models: HallFallsMeshes | null, rock: CoastRock) {
  const { x, y, z, size, seed } = rock;
  if (!models) {
    parts.push({ x, fishingObstacle: true, geometry: stone(x, y, z, size, seed, SEA_ROCKS) });
    return;
  }
  const smooth = atPianoShore(rock);
  const tones = smooth ? PIANO_SURF_TONES : SEA_ROCKS;
  const pose = shoreRockPose(rock);
  parts.push({ x, smooth, fishingObstacle: true, geometry: bakePart(shoreRockModel(rock, models), tones[Math.floor(hash(seed, 305) * tones.length)],
    pose.x, pose.y, pose.z, pose.sx, pose.sy, pose.sz, pose.yaw) });
}

function beach(parts: Parts, models: HallFallsMeshes | null) {
  const spanX = ISLAND_BOUNDS.x + 30;
  const z0 = ISLAND_BOUNDS.zMin - 30;
  const z1 = ISLAND_BOUNDS.zMax + 30;
  for (let n = 0; n < 12000; n += STRIDE) {
    const x = (hash(n, 341) * 2 - 1) * spanX;
    const z = z0 + hash(n, 342) * (z1 - z0);
    const sea = toSea(x, z);
    const pick = hash(n, 343);
    if (sea > -7.2 && sea < -0.6) {
      // on the sand: mostly pebbles, gathering toward the tideline; now and then a shell, a starfish, a log
      if (hash(n, 344) > 0.35 + (sea + 7.2) * 0.09) continue;
      if (pick < 0.74) parts.push({ x, geometry: stone(x, -0.02, z, 0.07 + hash(n, 345) ** 2 * 0.25, n, PEBBLES, models?.Coast_Pebble) });
      else if (pick < 0.93) {
        if (models) {
          parts.push({ x, geometry: bakePart(models.Coast_Scallop, SHELLS[n % SHELLS.length], x, 0.014, z,
            0.116, 0.10, 0.11, hash(n, 346) * 6.28) });
          continue;
        }
        const shell = new THREE.SphereGeometry(0.1, 6, 4).scale(1.2, 0.45, 0.9).rotateY(hash(n, 346) * 6.28).translate(x, 0.01, z);
        parts.push({ x, geometry: paint(shell, SHELLS[n % SHELLS.length]) });
      } else if (pick < 0.97) parts.push({ x, geometry: models
        ? bakePart(models.Coast_Star, "#ffd4b8", x, 0.016, z, 0.225, 0.20, 0.225, hash(n, 331) * 6.28)
        : starfish(x, z, n) });
      else {
        if (models) {
          const width = 0.74 + hash(n, 347) * 0.57;
          parts.push({ x, geometry: bakePart(models.Coast_Driftwood, DRIFTWOOD, x, 0.026, z, width, 0.86, 0.94, hash(n, 348) * 6.28) });
          continue;
        }
        const log = new THREE.CylinderGeometry(0.1, 0.14, 1.4 + hash(n, 347) * 1.4, 6)
          .rotateZ(Math.PI / 2)
          .rotateY(hash(n, 348) * 6.28)
          .translate(x, 0.08, z);
        parts.push({ x, geometry: paint(log, DRIFTWOOD) });
      }
    }
  }
  for (const { scatter, large, small } of COAST_ROCKS) {
    if (scatter % COAST_ROCK_STRIDE !== 0) continue;
    surfrock(parts, models, large);
    surfrock(parts, models, small);
  }
}

function pianoReefs(parts: Parts, models: HallFallsMeshes) {
  for (const reef of PIANO_REEFS) {
    const { x, y, z, sx, sy, sz, yaw } = reefPose(reef);
    parts.push({ x, fishingObstacle: true, geometry: bakePart(models[reef.part], "#ffffff", x, y, z, sx, sy, sz, yaw) });
  }
}

/** Deliberate low clusters to either side of the piano's seaward sightline.
 * Nothing is placed on the deck or in the straight approach to the gangway. */
function frontTidePools(parts: Parts, models: HallFallsMeshes) {
  const pools = [[-16.6, -1.2], [12.7, -0.5], [21, 2.2]] as const;
  for (let p = 0; p < pools.length; p++) {
    const [side, shore] = pools[p];
    const cx = HALL_FRONT_PIER.x + side, cz = SEA.zMax + shore;
    for (let i = 0; i < 11; i++) {
      const seed = p * 21 + i;
      const yaw = hash(seed, 541) * 6.28;
      const distance = (i ? 0.54 + hash(seed, 542) * 1.76 : 0);
      const x = cx + Math.cos(yaw) * distance * 1.26;
      const z = cz + Math.sin(yaw) * distance * 0.81;
      const swell = z > SEA.zMax;
      const large = i <= 1;
      const scale = large ? 0.85 + hash(seed, 543) * 0.48 : 0.11 + hash(seed, 543) * 0.26;
      const source = large ? models.Coast_Surfrock : i % 5 === 0 ? models.Coast_Scallop : models.Coast_Pebble;
      const tone = large ? "#a5aaa8" : i % 5 === 0 ? "#fff1dc" : "#ddd1b8";
      const y = swell ? SEA.level + (large ? -0.03 : 0.025) : 0.006;
      parts.push({ x, fishingObstacle: large && swell, geometry: bakePart(source, tone, x, y, z, scale * 1.17, scale, scale * 0.91, yaw) });
    }
  }
}

function mushrooms(parts: Parts) {
  TREES.forEach((tree, i) => {
    if (i % STRIDE !== 0 || woodland(tree.x, tree.z) < 0.5 || hash(i, 351) > 0.4) return;
    const count = 2 + Math.floor(hash(i, 352) * 3);
    const cap = CAPS[Math.floor(hash(i, 353) * CAPS.length)];
    for (let k = 0; k < count; k++) {
      const n = i * 8 + k;
      const angle = hash(n, 354) * Math.PI * 2;
      const out = (0.75 + hash(n, 355) * 0.5) * tree.scale;
      const x = tree.x + Math.cos(angle) * out;
      const z = tree.z + Math.sin(angle) * out;
      const s = 0.8 + hash(n, 356) * 0.9;
      parts.push({ x, geometry: paint(new THREE.CylinderGeometry(0.035 * s, 0.05 * s, 0.16 * s, 5).translate(x, 0.08 * s, z), STEM) });
      parts.push({
        x,
        geometry: paint(new THREE.SphereGeometry(0.13 * s, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1).translate(x, 0.14 * s, z), cap),
      });
    }
  });
}

export function buildIslandDressing(models: HallFallsMeshes | null) {
  const parts: Parts = [];
  streamReeds(parts);
  beach(parts, models);
  if (models) {
    frontTidePools(parts, models);
    pianoReefs(parts, models);
  }
  mushrooms(parts);
  const bands = new Map<string, { smooth: boolean; fishingObstacle: boolean; list: THREE.BufferGeometry[] }>();
  for (const part of parts) {
    const smooth = part.smooth ?? false;
    const fishingObstacle = part.fishingObstacle ?? false;
    const key = `${Math.floor(part.x / BAND)}:${smooth}:${fishingObstacle}`;
    const band = bands.get(key);
    if (band) band.list.push(part.geometry);
    else bands.set(key, { smooth, fishingObstacle, list: [part.geometry] });
  }
  return [...bands.entries()].map(([key, { list, smooth, fishingObstacle }]) => {
    const geometry = mergeParts(list);
    geometry.computeBoundingSphere();
    if (fishingObstacle) geometry.computeBoundingBox();
    return { key, smooth, geometry, fishingObstacle };
  });
}

export function IslandDressing() {
  const models = useHallFallsMeshes();
  const bands = useMemo(() => buildIslandDressing(models), [models]);
  const stones = useMemo(() => buildStreamStones(models), [models]);
  useEffect(() => () => stones.dispose(), [stones]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), []);
  const surfMaterial = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), []);
  useEffect(
    () => () => {
      bands.forEach(({ geometry }) => geometry.dispose());
    },
    [bands],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => surfMaterial.dispose(), [surfMaterial]);
  return (
    <group>
      <mesh name="fishing-obstacle" geometry={stones} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.72} />
      </mesh>
      {bands.map(({ key, geometry, smooth, fishingObstacle }) => (
        <mesh key={key} name={fishingObstacle ? "fishing-obstacle" : undefined} geometry={geometry} material={smooth ? surfMaterial : material} receiveShadow />
      ))}
    </group>
  );
}
