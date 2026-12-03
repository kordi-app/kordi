"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ILLUSORY_WALL } from "../../engine/cave";
import { CAVE, CLIFF, CRYSTALS, HARP, HARP_STRINGS, hash } from "../../engine/island";
import { POOL } from "../../engine/water";
import { FallsSpray } from "./falls-spray";
import { buildHarpWood, buildHarpBrass, HARP_STRING_BASE, harpStringLength } from "./harp-model";
import { ROCK, GOLD, mergeParts, paint, sinceHit, useBuilt } from "./shared";
import { poolRadius } from "./pool-shore";
import { Water } from "./water";

const POOL_SHORE: [number, number, number, number] = [POOL.x, POOL.z, POOL.r, CLIFF.front];

/** Falling water: blue-white sheets with bright streaks, thinner at the edges. */
function makeFallTexture(seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const sheet = ctx.createLinearGradient(0, 0, 128, 0);
  sheet.addColorStop(0, "rgba(150,205,235,0.15)");
  sheet.addColorStop(0.13, "rgba(153,213,223,0.86)");
  sheet.addColorStop(0.29, "rgba(82,145,155,0.70)");
  sheet.addColorStop(0.50, "rgba(71,125,138,0.74)");
  sheet.addColorStop(0.71, "rgba(94,158,170,0.75)");
  sheet.addColorStop(0.87, "rgba(166,222,231,0.88)");
  sheet.addColorStop(1, "rgba(150,205,235,0.15)");
  ctx.fillStyle = sheet;
  ctx.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 160; i++) {
    const x = 6 + hash(i, seed) * 116;
    const y = hash(i, seed + 1) * 512;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + hash(i, seed + 2) * 0.6})`;
    ctx.fillRect(x, y, 1 + hash(i, seed + 3) * 3, 24 + hash(i, seed + 4) * 96);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const HARP_Z = (HARP.zMin + HARP.zMax) / 2;
const MOSS = "#8fb36a";
const MOSS_DARK = "#7a9f58";
const CLIFF_SHADE = new THREE.Color("#555f5e");
const CLIFF_SURFACE = new THREE.Color("#828779");
/** The two cliff faces either side of the cave mouth */
const CLIFF_PARTS = [
  { x0: CLIFF.x0, x1: CLIFF.caveX0 },
  { x0: CLIFF.caveX1, x1: CLIFF.x1 },
];

/** The cave's way in (cave.ts ILLUSORY_WALL): the dark of the mouth, its deeper dark, and the rock round it */
const MOUTH = { width: ILLUSORY_WALL.width + 0.5, height: 3.2 };
const MOUTH_DARK = "#2a2530";
const MOUTH_DEEP = "#0d0b12";
const MOUTH_ROCK = ["#857b6f", "#968c80", "#7a7166"];

/** Where the mouth's sides stop rising and its round top begins, as a share of its height */
const MOUTH_SPRING = 0.45;

/** A round-topped arch, `w` wide and `h` high at its crown, standing on y = 0 */
function archShape(w: number, h: number) {
  const shape = new THREE.Shape();
  const half = w / 2;
  const spring = h * MOUTH_SPRING;
  shape.moveTo(-half, 0);
  shape.lineTo(-half, spring);
  // over the top, from the left side round to the right
  shape.absellipse(0, spring, half, h - spring, Math.PI, 0, true);
  shape.lineTo(half, 0);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 16);
}

/**
 * The mouth of the cave in the cliff: a dark arch going into the rock, darker
 * further in, ringed by rough stones (a low pile either side, then round over
 * the top) and rubble fallen at its foot. Walking into the dark is walking in.
 */
function caveMouth(x: number) {
  const front = CLIFF.front;
  const parts: THREE.BufferGeometry[] = [
    paint(archShape(MOUTH.width, MOUTH.height).translate(x, 0, front + 0.03), MOUTH_DARK),
    paint(archShape(MOUTH.width * 0.7, MOUTH.height * 0.8).translate(x, 0, front + 0.05), MOUTH_DEEP),
  ];
  const stone = (seed: number, size: number, px: number, py: number, pz: number, squash = 1) =>
    paint(
      new THREE.DodecahedronGeometry(size, 0)
        .scale(1, squash, 0.8)
        .rotateY(hash(seed, 92) * 3)
        .rotateZ((hash(seed, 93) - 0.5) * 0.6)
        .translate(px, py, pz),
      MOUTH_ROCK[seed % MOUTH_ROCK.length],
    );
  // either side, a low pile up to where the arch turns: the lowest stone the biggest
  const spring = MOUTH.height * MOUTH_SPRING;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const seed = (side > 0 ? 40 : 20) + k;
      const size = 0.6 - k * 0.12 + hash(seed, 94) * 0.08;
      const out = MOUTH.width / 2 + 0.22 + hash(seed, 95) * 0.12;
      parts.push(stone(seed, size, x + side * out, 0.35 + k * spring * 0.62, front + 0.28, 0.85));
    }
  }
  // then round over the top, following the arch
  const RING = 7;
  for (let k = 0; k <= RING; k++) {
    const a = Math.PI - (k / RING) * Math.PI;
    const seed = 80 + k;
    const size = 0.42 + hash(seed, 94) * 0.16;
    parts.push(
      stone(
        seed,
        size,
        x + Math.cos(a) * (MOUTH.width / 2 + 0.28),
        spring + Math.sin(a) * (MOUTH.height - spring + 0.28),
        front + 0.26,
        0.8,
      ),
    );
  }
  // rubble fallen at the foot, kept to the sides so the way in stays clear
  for (let k = 0; k < 5; k++) {
    const side = k % 2 === 0 ? -1 : 1;
    const seed = 60 + k;
    const size = 0.13 + hash(seed, 96) * 0.14;
    const px = x + side * (MOUTH.width / 2 - 0.1 + hash(seed, 97) * 0.9);
    parts.push(stone(seed, size, px, size * 0.5, front + 0.55 + hash(seed, 98) * 0.9, 0.6));
  }
  return parts;
}

/** A weathered face inside the original collision envelope. Keep the outer edges
 * and the cave opening straight so the mesh joins the rest of the cliff. */
function cliffFace(part: (typeof CLIFF_PARTS)[number]) {
  const width = part.x1 - part.x0;
  const depth = CLIFF.front - CLIFF.back;
  const geometry = new THREE.BoxGeometry(width, CLIFF.top, depth, Math.ceil(width / 1.4), 12, 1);
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const worldX = part.x0 + width / 2 + x;
    const height = y + CLIFF.top / 2;
    const seam = Math.sin(height * 1.85 + Math.sin(worldX * 0.43) * 0.9);
    const mass = Math.sin(worldX * 1.08 + height * 0.19) * Math.cos(height * 0.72);
    const edge = Math.min(1, (width / 2 - Math.abs(x)) / 1.4, height, CLIFF.top - height);
    if (z > 0) position.setZ(i, z - Math.max(0, edge) * (0.56 + seam * 0.23 + mass * 0.24));
    color.copy(CLIFF_SHADE).lerp(CLIFF_SURFACE, THREE.MathUtils.clamp(0.56 + seam * 0.26 + mass * 0.17, 0, 1));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry.translate((part.x0 + part.x1) / 2, CLIFF.top / 2, (CLIFF.front + CLIFF.back) / 2);
}

function cliffGeometry() {
  return mergeParts(CLIFF_PARTS.map(cliffFace));
}

/** Moss, weathering and cave details around the cliff face. */
function cliffDressingGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (const part of CLIFF_PARTS) {
    // the mossy cap, a hair proud of the cliff all round
    const w = part.x1 - part.x0;
    parts.push(
      paint(new THREE.BoxGeometry(w + 0.3, 0.3, CLIFF.front - CLIFF.back + 0.4).translate((part.x0 + part.x1) / 2, CLIFF.top + 0.1, (CLIFF.front + CLIFF.back) / 2), MOSS),
    );
    for (let x = part.x0 + 0.8; x < part.x1 - 0.8; x += 1.6 + hash(Math.round(x * 10), 66) * 2.2) {
      const drop = 0.4 + hash(Math.round(x * 10), 67) * 1.1;
      parts.push(
        paint(
          new THREE.BoxGeometry(0.7 + hash(Math.round(x * 10), 68) * 1.2, drop, 0.18).translate(x, CLIFF.top - drop / 2 + 0.05, CLIFF.front + 0.12),
          MOSS_DARK,
        ),
      );
    }
  }
  // where the cliff opens: the cave's way in
  parts.push(...caveMouth(ILLUSORY_WALL.x));
  // the lip the falls pour over, spanning the cave mouth
  // (its front stops just behind the falling sheet, so the two never z-fight)
  parts.push(paint(new THREE.BoxGeometry(CAVE.x1 - CAVE.x0 + 1.4, 0.55, CLIFF.front - CLIFF.back + 0.3).translate((CAVE.x0 + CAVE.x1) / 2, CLIFF.top - 0.15, (CLIFF.front + CLIFF.back) / 2 - 0.05), "#8e8578"));
  parts.push(paint(new THREE.BoxGeometry(CAVE.x1 - CAVE.x0 + 1.6, 0.22, CLIFF.front - CLIFF.back + 0.6).translate((CAVE.x0 + CAVE.x1) / 2, CLIFF.top + 0.2, (CLIFF.front + CLIFF.back) / 2), MOSS));
  return mergeParts(parts);
}

/** Boulders tucked against the cliff foot, pebbles round the pool, stones under the crystals. */
const ROCKS: { x: number; y: number; z: number; s: number; flat: number; turn: number }[] = (() => {
  const out: { x: number; y: number; z: number; s: number; flat: number; turn: number }[] = [];
  let n = 0;
  for (const part of CLIFF_PARTS) {
    for (let x = part.x0 + 1; x < part.x1 - 0.5; x += 1.8 + hash(n, 71) * 2.6) {
      n++;
      if (x > POOL.x - POOL.r - 1.2 && x < POOL.x + POOL.r + 1.2) continue; // keep the pool's banks clear
      if (Math.abs(x - ILLUSORY_WALL.x) < MOUTH.width / 2 + 0.4) continue; // and the cave's mouth
      const s = 0.35 + hash(n, 72) * 0.5;
      out.push({ x, y: s * 0.3, z: CLIFF.front + s * 0.1, s, flat: 0.6 + hash(n, 73) * 0.3, turn: hash(n, 74) * 6 });
    }
  }
  // Leave the approach open. Weathered stone collects in two uneven clusters,
  // with smaller half-buried pieces around the larger anchors.
  for (const [cluster, angle] of [0.47, 2.55].entries()) {
    for (let k = 0; k < 5; k++) {
      const seed = cluster * 13 + k;
      const a = angle + (k - 2) * 0.115 + hash(seed, 75) * 0.055;
      const r = poolRadius(POOL.r, a) + (k === 2 ? 0.25 : (hash(seed, 70) - 0.35) * 0.5);
      const s = k === 2 ? 0.53 + cluster * 0.12 : 0.12 + hash(seed, 76) * 0.22;
      out.push({ x: POOL.x + Math.cos(a) * r, y: s * 0.18, z: POOL.z + Math.sin(a) * r, s, flat: 0.48 + hash(seed, 73) * 0.22, turn: hash(seed, 77) * 6 });
    }
  }
  CRYSTALS.forEach((crystal, i) => out.push({ x: crystal.x, y: 0.05, z: crystal.z, s: 0.55, flat: 0.45, turn: i }));
  return out;
})();

/**
 * Small shards clustered round each singing crystal (one mesh), coloured like
 * their crystal and glowing faintly in their own colour.
 */
function shardsGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  CRYSTALS.forEach((crystal, i) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + hash(i * 7 + k, 81) * 0.8;
      const h = 0.25 + hash(i * 7 + k, 82) * 0.3;
      const shard = new THREE.OctahedronGeometry(1, 0)
        .scale(0.11, h, 0.11)
        .rotateZ(-0.45) // lean outward…
        .rotateY(-a) // …away from the big crystal
        .translate(crystal.x + Math.cos(a) * 0.5, h * 0.55, crystal.z + Math.sin(a) * 0.5);
      parts.push(paint(shard, new THREE.Color(crystal.color).offsetHSL(0, 0, -0.08 * hash(k, 83))));
    }
  });
  return mergeParts(parts);
}

/** A standard material whose emissive takes the vertex colour, so each shard glows in its own hue. */
function shardMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: "#ffffff", emissiveIntensity: 0.45, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;",
    );
  };
  material.customProgramCacheKey = () => "harp-shards";
  return material;
}

export function HarpFalls() {
  const texture = useMemo(() => makeFallTexture(7), []);
  const spray = useMemo(() => makeFallTexture(17), []);
  useEffect(
    () => () => {
      texture.dispose();
      spray.dispose();
    },
    [texture, spray],
  );
  const sprayMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const poolGeometry = useMemo(() => {
    const geometry = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
    const position = geometry.getAttribute("position");
    for (let i = 1; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const radius = poolRadius(POOL.r, Math.atan2(z, x));
      position.setXYZ(i, x * radius, 0, z * radius);
    }
    return geometry;
  }, []);
  useEffect(() => () => poolGeometry.dispose(), [poolGeometry]);
  const strings = useRef<(THREE.Mesh | null)[]>([]);
  const crystals = useRef<(THREE.Mesh | null)[]>([]);
  const fall = useRef<THREE.MeshStandardMaterial>(null);
  const cliff = useBuilt(cliffGeometry);
  const dressing = useBuilt(cliffDressingGeometry);
  const harpWood = useBuilt(buildHarpWood);
  const harpBrass = useBuilt(buildHarpBrass);
  const shards = useBuilt(shardsGeometry);
  const shardGlow = useBuilt(shardMaterial);
  const rocks = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = rocks.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const c = new THREE.Color();
    ROCKS.forEach((rock, i) => {
      q.setFromEuler(e.set(rock.turn * 0.3, rock.turn, rock.turn * 0.2));
      mesh.setMatrixAt(i, m.compose(p.set(rock.x, rock.y, rock.z), q, sc.set(rock.s * 1.15, rock.s * rock.flat, rock.s)));
      mesh.setColorAt(i, c.set(rock.z > CLIFF.front ? "#858777" : ROCK).offsetHSL(0, (hash(i, 78) - 0.5) * 0.06, (hash(i, 79) - 0.6) * 0.18));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  useFrame(({ clock }, delta) => {
    if (fall.current?.map) fall.current.map.offset.y += delta * 1.5; // water falling
    if (sprayMaterial.current?.map) sprayMaterial.current.map.offset.y += delta * 2.3; // a faster sheet in front
    const now = clock.getElapsedTime();
    HARP_STRINGS.forEach((string, i) => {
      const mesh = strings.current[i];
      if (!mesh) return;
      const t = sinceHit(`harp:${i}`, now);
      const shimmer = t < 1.5 ? Math.exp(-t * 2.5) : 0;
      // An unplayed string has an infinite age. Skip the sine at rest so its
      // transform stays finite on the very first approach, before any pluck.
      mesh.position.x = string.x + (shimmer > 0 ? Math.sin(t * 60) * 0.04 * shimmer : 0);
      (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.16 + shimmer * 2;
    });
    CRYSTALS.forEach((_, i) => {
      const mesh = crystals.current[i];
      if (!mesh) return;
      const t = sinceHit(`crystal:${i}`, now);
      mesh.rotation.y = now * 0.6 + i;
      (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + (t < 2 ? Math.exp(-t * 2) * 2 : 0);
    });
  });

  const caveWidth = CAVE.x1 - CAVE.x0;
  return (
    <group>
      <mesh geometry={cliff} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      {/* cave walls and floor */}
      {[CAVE.x0 - 2, CAVE.x1 + 2].map((x) => (
        <mesh key={x} position={[x, CLIFF.top / 2, (CLIFF.back + CAVE.back) / 2 - 1]} castShadow>
          <boxGeometry args={[4, CLIFF.top, CLIFF.back - CAVE.back + 2]} />
          <meshStandardMaterial color={ROCK} roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[(CAVE.x0 + CAVE.x1) / 2, CLIFF.top / 2, CAVE.back - 1]}>
        <boxGeometry args={[caveWidth + 8, CLIFF.top, 2]} />
        <meshStandardMaterial color={ROCK} roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(CAVE.x0 + CAVE.x1) / 2, 0.012, (CLIFF.front + CAVE.back) / 2]}>
        <planeGeometry args={[caveWidth, CLIFF.front - CAVE.back]} />
        <meshStandardMaterial color="#4a4560" roughness={1} />
      </mesh>
      {/* the waterfall over the cave mouth, and its pool */}
      <mesh position={[(CAVE.x0 + CAVE.x1) / 2, CLIFF.top / 2, CLIFF.front + 0.15]}>
        <planeGeometry args={[caveWidth + 0.6, CLIFF.top]} />
        <meshStandardMaterial
          ref={fall}
          map={texture}
          transparent
          opacity={0.84}
          depthWrite={false}
          emissive="#cfe9ff"
          emissiveIntensity={0.12}
        />
      </mesh>
      <mesh position={[(CAVE.x0 + CAVE.x1) / 2, CLIFF.top / 2, CLIFF.front + 0.35]}>
        <planeGeometry args={[caveWidth + 0.2, CLIFF.top]} />
        <meshStandardMaterial
          ref={sprayMaterial}
          map={spray}
          transparent
          opacity={0.24}
          depthWrite={false}
          emissive="#e6f4ff"
          emissiveIntensity={0.13}
        />
      </mesh>
      <Water kind="pool" geometry={poolGeometry} shore={POOL_SHORE} position={[POOL.x, POOL.level, POOL.z]} />
      {/* mist rising and droplets thrown out where the water lands (one mesh, alive in its shader) */}
      <FallsSpray position={[(CAVE.x0 + CAVE.x1) / 2, POOL.level, CLIFF.front + 0.25]} halfWidth={caveWidth / 2} />
      {/* The harp standing in the spray: carved wood, brass and glowing strings. */}
      <group position={[0, 0, HARP_Z]}>
        {HARP_STRINGS.map((string, i) => (
          <mesh
            key={i}
            ref={(el) => {
              strings.current[i] = el;
            }}
            position={[string.x, HARP_STRING_BASE + harpStringLength(string.x) / 2, 0]}
          >
            <cylinderGeometry args={[0.038, 0.038, harpStringLength(string.x), 8]} />
            <meshStandardMaterial color="#f7cf77" emissive="#ffb35c" emissiveIntensity={0.16} />
          </mesh>
        ))}
        <mesh geometry={harpWood} castShadow receiveShadow>
          <meshStandardMaterial color="#8c472a" roughness={0.38} />
        </mesh>
        <mesh geometry={harpBrass}>
          <meshStandardMaterial color={GOLD} roughness={0.32} metalness={0.42} />
        </mesh>
      </group>
      {/* singing crystals in the cave */}
      {CRYSTALS.map((crystal, i) => (
        <mesh
          key={i}
          ref={(el) => {
            crystals.current[i] = el;
          }}
          position={[crystal.x, 0.75, crystal.z]}
          scale={[0.45, 0.8, 0.45]}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={crystal.color} emissive={crystal.color} emissiveIntensity={0.6} roughness={0.15} />
        </mesh>
      ))}
      <mesh geometry={shards} material={shardGlow} />
      <mesh geometry={dressing} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} flatShading />
      </mesh>
      <instancedMesh ref={rocks} args={[undefined, undefined, ROCKS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.92} flatShading />
      </instancedMesh>
    </group>
  );
}
