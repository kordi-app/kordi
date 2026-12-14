"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  CASE_THICKNESS,
  CRUMBLE_DELAY,
  CRUMBLE_DOWN_TIME,
  PLATFORM_THICKNESS,
  BEAM_LAMP_ABOVE,
  BELL_GONE,
  BELL_WARN,
  alwaysLit,
  bellGone,
  bellPhase,
  beamLight,
  beamWidthAt,
  beamX,
  gearState,
  goalSpots,
  courseRuntime,
  isSolid,
  liftOffset,
  slideOffset,
  depthOffset,
  type Beam,
  type CourseDef,
  type Platform,
} from "../engine/course";
import { anchorStar, starPreview, starWindow } from "../engine/encore";
import { EncoreScene, MovingTrim, stepTint } from "./encore-scene";
import { createKeySight, fadeOverheadKey, keyAtlas, mapKey } from "./encore-keys";
import { CrownMesh } from "@/entities/character/three";
import { useKeySprings } from "./hooks/use-key-springs";
import { useWorldMotion } from "./hooks/use-world-motion";
import { StormTemple } from "./storm-temple";
import { AirMotes, SkyDais, SkyGardens } from "./course-scenery";

const COLORS: Record<Platform["kind"], string> = {
  white: "#fbf8f2",
  black: "#24201c",
  rest: "#f1e7d2",
  goal: "#e3b341",
};

/** The storm temple's steps are weathered stone (and its summit old gold). */
const STONE_COLORS: Record<Platform["kind"], string> = {
  white: "#e1d5c4",
  black: "#554754",
  rest: "#c9b9ae",
  goal: "#d9a640",
};

/** Terrain with a behavior gets its own colour so you can read it before stepping on it. */
const BEHAVIOR_COLORS: Record<NonNullable<Platform["behavior"]>, string> = {
  slide: "#cfe2ff", // airy blue: it moves
  crumble: "#e8cfa6", // sandy: it won't hold
  bounce: "#ff9ec0", // rubbery pink: it springs
  lift: "#9db4c4", // cold blue-grey stone: adrift, rising and sinking
  bell: "#c79a4e", // bell bronze: it goes when the bell tolls
};
const BELL_WARN_GLOW = new THREE.Color("#ff9a3a");

const FALL_SPEED = 6;
const PRESSED_GLOW = { day: new THREE.Color("#b9a8ff"), night: new THREE.Color("#ffe9a8") };
const BEAM_COLOR = "#fff1c4";
const LANTERN_COLOR = "#ffcf7a";
/** How fast a step fades in and out of the dark (per second, exponential). */
const FADE_RATE = 14;

/** Deterministic noise so clouds and stars stay put between renders. */
function hash(i: number, salt: number) {
  const x = Math.sin(i * 57.3 + salt * 19.1) * 43758.5453;
  return x - Math.floor(x);
}

/** One cloud's puffs, in cloud space: [x, y, z, radius]. The low, wide ones flatten its belly. */
const PUFFS = [
  [0, 0, 0, 1],
  [0.9, -0.15, 0.1, 0.75],
  [-0.9, -0.2, -0.1, 0.7],
  [0.35, 0.35, -0.2, 0.65],
  [-0.3, 0.22, 0.25, 0.55],
  [0.1, -0.38, 0, 1.15],
  [1.35, -0.33, 0.16, 0.5],
  [-1.42, -0.31, -0.14, 0.43],
] as const;
const CLOUD_TOP = new THREE.Color("#fffaf2");
const CLOUD_BELLY = new THREE.Color("#b5c7e4");

/**
 * The cloud backdrop: every puff of every cloud in one instanced mesh (one
 * draw call). Puffs lower in a cloud are tinted a touch blue-grey, so each
 * cloud reads as lit from above rather than as flat white blobs.
 */
function Clouds({ clouds }: { clouds: readonly { x: number; y: number; z: number; scale: number }[] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const count = clouds.length * PUFFS.length;
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    clouds.forEach((c, ci) => {
      PUFFS.forEach(([px, py, pz, r], pi) => {
        const i = ci * PUFFS.length + pi;
        const spread = 0.9 + hash(ci, 71) * 0.42;
        const lift = 0.72 + hash(ci, 72) * 0.46;
        const puff = r * c.scale * (0.88 + hash(i, 74) * 0.2);
        matrix
          .makeScale(puff * spread, puff * 0.54 * lift, puff * 0.81)
          .setPosition(c.x + px * c.scale * spread, c.y + py * c.scale * lift, c.z + pz * c.scale);
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, color.copy(CLOUD_BELLY).lerp(CLOUD_TOP, THREE.MathUtils.clamp((py + 0.4) / 0.75, 0, 1)));
      });
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [clouds]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}

/** A slow-moving cloud deck below the playable keys. Noise is sampled in
 * the plane's coordinates, so the pattern stays in the world as you climb. */
function CloudDeck() {
  const reduced = useWorldMotion();
  const time = useRef({ value: 0 });
  const material = useMemo(() => {
    const mist = new THREE.MeshStandardMaterial({ roughness: 1 });
    mist.onBeforeCompile = (shader) => {
      shader.uniforms.uCloudTime = time.current;
      shader.vertexShader = `varying vec2 vCloudDeck;
${shader.vertexShader}`.replace(
        "#include <begin_vertex>", `#include <begin_vertex>
        vCloudDeck = position.xy;`,
      );
      const noise = `
        float cloudHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float cloudNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), f.x),
                     mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0)), f.x), f.y);
        }`;
      shader.fragmentShader = `varying vec2 vCloudDeck; uniform float uCloudTime; ${noise}
${shader.fragmentShader}`.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 drift = vec2(vCloudDeck.x * 0.19 - uCloudTime * 0.026, vCloudDeck.y * 0.34);
        float puff = 0.66 * cloudNoise(drift) + 0.24 * cloudNoise(drift * 2.27 + vec2(9.4, 1.8));
        puff += .10 * cloudNoise(drift * 5.1);
        float top = smoothstep(.29, .7, puff);
        float rim = smoothstep(.42, .52, puff) * (1.0 - top);
        float shafts = max(0.,sin(dot(vCloudDeck, vec2(.95, .52)) + .55 * puff));
        diffuseColor.rgb = mix(vec3(.20,.51,.91),vec3(1.04,1.03,.98),top)
          + rim * vec3(.22,.18,.11) + pow(shafts, 6.) * vec3(.15,.12,.08);`,
      );
    };
    mist.customProgramCacheKey = () => "cloud-course-deck";
    return mist;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => { if (!reduced.matches) time.current.value = clock.getElapsedTime(); });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={material}>
      <planeGeometry args={[140, 80]} />
    </mesh>
  );
}

/** The goal's treasure: a chest with a crown hovering over it (just the chest once you own that crown). */
function Treasure({ x, y, z, kind, crown: showCrown }: { x: number; y: number; z: number; kind: React.ComponentProps<typeof CrownMesh>["kind"]; crown: boolean }) {
  const crown = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // the lid breathes open a crack, letting the glow inside peek out
    if (lid.current) lid.current.rotation.x = -(0.16 + Math.max(0, Math.sin(t * 1.4)) * 0.14);
    if (!crown.current) return;
    crown.current.rotation.y = t * 1.2;
    crown.current.position.y = 1.35 + Math.sin(t * 2) * 0.12;
  });
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.9, 0.6, 0.6]} />
        <meshStandardMaterial color="#8a5a2b" roughness={0.6} />
      </mesh>
      {/* gold corner bands and a lock plate */}
      {[-0.36, 0.36].map((bx) => (
        <mesh key={bx} position={[bx, 0.3, 0]}>
          <boxGeometry args={[0.07, 0.62, 0.62]} />
          <meshStandardMaterial color="#e3b341" metalness={0.45} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0.48, 0.305]}>
        <boxGeometry args={[0.16, 0.2, 0.03]} />
        <meshStandardMaterial color="#e3b341" metalness={0.45} roughness={0.3} />
      </mesh>
      {/* treasure light inside, seen through the open crack */}
      <mesh position={[0, 0.595, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.82, 0.52]} />
        <meshBasicMaterial color="#ffe08a" toneMapped={false} />
      </mesh>
      {/* the rounded lid, hinged along the back edge */}
      <group ref={lid} position={[0, 0.6, -0.3]}>
        <mesh position={[0, 0, 0.3]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.3, 0.3, 0.94, 16, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#8a5a2b" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
        {[-0.36, 0.36].map((bx) => (
          <mesh key={bx} position={[bx, 0, 0.3]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.315, 0.315, 0.08, 16, 1, false, 0, Math.PI]} />
            <meshStandardMaterial color="#e3b341" metalness={0.45} roughness={0.3} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      {showCrown ? (
        <group ref={crown}>
          <CrownMesh kind={kind} />
        </group>
      ) : null}
    </group>
  );
}

/** Soft white texture with alpha `f(u, v)` (both 0–1 → 0–1). */
function makeAlphaTexture(f: (u: number, v: number) => number) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const alpha = f(px / (size - 1), 1 - py / (size - 1));
      const o = (py * size + px) * 4;
      image.data[o] = image.data[o + 1] = image.data[o + 2] = 255;
      image.data[o + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Fake volumetric light on a cone: bright where you look straight through it,
 * fading to nothing where its surface turns edge-on, so the shaft has no hard
 * outline. Brightest near the lamp, thinning toward the water.
 */
const SHAFT_VERTEX = /* glsl */ `
  uniform float uHeight;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vUp;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    vNormal = normalize(normalMatrix * normal);
    vUp = position.y / uHeight + 0.5;
    gl_Position = projectionMatrix * mv;
  }
`;
const SHAFT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vUp;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float body = pow(facing, 2.2);
    float fall = mix(0.3, 1.0, pow(vUp, 1.4));
    gl_FragColor = vec4(uColor, body * fall * uOpacity);
    #include <colorspace_fragment>
  }
`;

/**
 * A searchlight: a cone of light from a lamp above the course, swinging with
 * the same clock the physics reads. The cone's width at each height is
 * beamWidthAt — what you see lit is exactly what will hold you.
 */
function Searchlight({ beam, course, pool }: { beam: Beam; course: CourseDef; pool: THREE.Texture }) {
  const group = useRef<THREE.Group>(null);
  const top = course.platforms[course.goalIndex].y;
  const height = top + BEAM_LAMP_ABOVE;
  const radiusTop = beamWidthAt(course, beam, height) / 2;
  const radiusBottom = beamWidthAt(course, beam, 0) / 2;

  const shaft = useMemo(() => {
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 48, 1, true);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(BEAM_COLOR) },
        uOpacity: { value: 0.32 },
        uHeight: { value: height },
      },
      vertexShader: SHAFT_VERTEX,
      fragmentShader: SHAFT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    return { geometry, material };
  }, [radiusTop, radiusBottom, height]);
  useEffect(
    () => () => {
      shaft.geometry.dispose();
      shaft.material.dispose();
    },
    [shaft],
  );

  useFrame(() => {
    if (group.current) group.current.position.x = beamX(beam, courseRuntime.time);
  });
  return (
    <group ref={group}>
      {/* the shaft, centred between the two rows of steps */}
      <mesh position={[0, height / 2, -1.3]} geometry={shaft.geometry} material={shaft.material} />
      {/* where it meets the water: a soft pool of light */}
      <mesh position={[0, 0.02, -1.3]} rotation={[-Math.PI / 2, 0, 0]} scale={[radiusBottom * 2.2, radiusBottom * 2.2, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={pool}
          color={BEAM_COLOR}
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* the lamp it hangs from: a wide floodlight with a glowing lens */}
      <mesh position={[0, height + 0.3, -1.3]}>
        <cylinderGeometry args={[radiusTop * 0.7, radiusTop * 1.05, 0.6, 32]} />
        <meshStandardMaterial color="#20243a" />
      </mesh>
      <mesh position={[0, height - 0.01, -1.3]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radiusTop, 32]} />
        <meshBasicMaterial color={BEAM_COLOR} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A low-contrast tide behind the searchlight pools, not a new light source. */
function NightWater() {
  const reduced = useWorldMotion();
  const time = useRef({ value: 0 });
  const material = useMemo(() => {
    const water = new THREE.MeshStandardMaterial({ color: "#0d1432", roughness: 0.89 });
    water.onBeforeCompile = (shader) => {
      shader.uniforms.uNightTide = time.current;
      shader.vertexShader = `varying vec2 vNightWater;
${shader.vertexShader}`.replace(
        "#include <begin_vertex>", `#include <begin_vertex>
        vNightWater = position.xy;`,
      );
      shader.fragmentShader = `varying vec2 vNightWater; uniform float uNightTide;
${shader.fragmentShader}`.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec2 p = vNightWater;
        float t = uNightTide * .64;
        float ripple = sin(.8*p.x + 1.9*p.y - t) + .38*sin(2.4*p.x + t);
        float wave = sin(p.y * 12. + ripple * 1.7 + t);
        float broken = smoothstep(.18,.99,sin(1.58*p.x - p.y*3. + ripple));
        float path = exp(-abs(p.x + 3.2 + ripple) * .39);
        float sheen = smoothstep(.62,.99,wave) * broken;
        totalEmissiveRadiance += vec3(.008,.019,.063) * (.78 + .32 * ripple)
          + vec3(.024,.045,.12) * (path + sheen)
          + vec3(.16,.28,.5) * path * sheen;`,
      );
    };
    water.customProgramCacheKey = () => "night-course-tide";
    return water;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => { if (!reduced.matches) time.current.value = clock.getElapsedTime(); });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow>
      <planeGeometry args={[140, 80]} />
    </mesh>
  );
}

/** Two short strokes at each corner of the actual landing plane.
 * Unlike a box outline, they don't suggest that the side is a surface. */
function landingOutline(width: number, depth: number) {
  const vertices: number[] = [];
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const px = x * (width / 2 - 0.035);
      const pz = z * (depth / 2 - 0.035);
      vertices.push(
        px - x * width * 0.25, 0, pz, px, 0, pz,
        px, 0, pz, px, 0, pz - z * depth * 0.25,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

/** Night backdrop: stars that ignore the fog, and a moon. */
function NightSky() {
  const geometry = useMemo(() => {
    const COUNT = 420;
    const positions = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = (hash(i, 11) - 0.5) * 140;
      positions[i * 3 + 1] = hash(i, 12) * 60 - 4;
      positions[i * 3 + 2] = -30 - hash(i, 13) * 20;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const moonGlow = useMemo(() => makeAlphaTexture((u, v) =>
    Math.max(0, 1 - 2 * Math.hypot(u - 0.5, v - 0.5)) ** 1.7), []);
  useEffect(() => () => moonGlow.dispose(), [moonGlow]);
  const stars = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    const material = stars.current?.material as THREE.PointsMaterial | undefined;
    if (material) material.opacity = 0.75 + Math.sin(clock.getElapsedTime() * 1.7) * 0.15; // a slow twinkle
  });

  return (
    <group>
      <points ref={stars} geometry={geometry}>
        <pointsMaterial color="#ffffff" size={0.22} sizeAttenuation transparent fog={false} depthWrite={false} />
      </points>
      <mesh position={[16, 26, -34]}>
        <sphereGeometry args={[2.4, 32, 24]} />
        <meshBasicMaterial color="#fff4d6" fog={false} toneMapped={false} />
      </mesh>
      <mesh position={[16, 26, -34.5]}>
        <planeGeometry args={[14, 14]} />
        <meshBasicMaterial map={moonGlow} color="#a5bcff" transparent opacity={0.56}
          blending={THREE.AdditiveBlending} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A little lantern on a landing: the night course's safe spots carry their own light. */
function Lantern({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.9, 6]} />
        <meshStandardMaterial color="#2a2a3a" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.14, 16, 12]} />
        <meshBasicMaterial color={LANTERN_COLOR} toneMapped={false} />
      </mesh>
      {/* a little cap and collar, so it reads as a lamp rather than a ball on a stick */}
      <mesh position={[0, 1.16, 0]}>
        <coneGeometry args={[0.17, 0.14, 6]} />
        <meshStandardMaterial color="#2a2a3a" />
      </mesh>
      <mesh position={[0, 0.85, 0]}>
        <cylinderGeometry args={[0.08, 0.06, 0.06, 8]} />
        <meshStandardMaterial color="#2a2a3a" />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <sphereGeometry args={[0.3, 12, 8]} />
        <meshBasicMaterial color={LANTERN_COLOR} transparent opacity={0.14} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * A jump course: floating keys going up. The cloud course sits over a cloud
 * sea in daylight; the night course over dark water under stars, where steps
 * only show — and only hold — while a searchlight is on them.
 */
export const CourseScene = memo(function CourseScene({
  course,
  player,
  pressed,
  rewardOwned,
}: {
  course: CourseDef;
  player: THREE.Vector3;
  /** keys held down right now; read every frame */
  pressed: RefObject<ReadonlySet<number>>;
  /** you already have this course's crown: the treasure shows no crown */
  rewardOwned: boolean;
}) {
  const { platforms, beams } = course;
  const night = beams !== undefined;
  const encore = ["lagoon","clockwork","symphony"].includes(course.id);
  const temple = course.id === "ruins";
  const clouds = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        x: (hash(i, 1) - 0.5) * 50,
        y: 2 + hash(i, 2) * 26,
        z: -8 - hash(i, 3) * 14,
        scale: 1.2 + hash(i, 4) * 2.2,
      })).concat(Array.from({ length: 16 }, (_, i) => ({
        x: -15 + (i % 8) * 4.3,
        y: -.48 + hash(i, 31) * .35,
        z: i < 8 ? -7 - hash(i, 32) * 3 : 7.5 + hash(i, 32) * 2,
        scale: 1.45 + hash(i, 33) * 1.23,
      }))),
    [],
  );
  // round, soft-edged glow for where a searchlight meets the water
  const poolTexture = useMemo(
    () => makeAlphaTexture((u, v) => Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.6),
    [],
  );
  useEffect(() => () => poolTexture.dispose(), [poolTexture]);
  const outlines = useMemo(
    () => night || course.id === "symphony" ? platforms.map((p) => landingOutline(p.width, p.depth)) : [],
    [course.id, night, platforms],
  );
  useEffect(() => () => outlines.forEach((g) => g.dispose()), [outlines]);
  const atlas = useMemo(() => keyAtlas(course.id), [course.id]);
  useEffect(() => () => atlas.dispose(), [atlas]);
  // the same boxes as before, with softened edges (same bounds: the top is exactly where you land)
  const shapes = useMemo(
    () =>
      platforms.map((p) => {
        const top = new RoundedBoxGeometry(p.width, PLATFORM_THICKNESS, p.depth, 2, 0.07);
        const base = new RoundedBoxGeometry(p.width + 0.16, CASE_THICKNESS, p.depth + 0.16, 2, 0.05);
        if (p.kind !== "goal") mapKey(p, top, base);
        return { top, base };
      }),
    [platforms],
  );
  useEffect(
    () => () =>
      shapes.forEach(({ top, base }) => {
        top.dispose();
        base.dispose();
      }),
    [shapes],
  );

  const platformGroups = useRef<(THREE.Group | null)[]>([]);
  /** each step's top slab, for the pressed glow */
  const tops = useRef<(THREE.Mesh | null)[]>([]);
  /** each step's resting glow (lanterns, the goal), restored when it's let go */
  const restGlow = useMemo(
    () =>
      platforms.map((p, i) => {
        const lantern = night && alwaysLit(p);
        const tint = stepTint(course, p, i);
        if (tint) return { colour: new THREE.Color(tint), intensity: .15 };
        return {
          colour: new THREE.Color(lantern ? LANTERN_COLOR : p.kind === "goal" ? "#a06a00" : night ? BEAM_COLOR : "#000000"),
          intensity: lantern ? 0.35 : p.kind === "goal" ? 0.3 : 0,
        };
      }),
    [platforms, night, course],
  );
  const sight = useMemo(() => createKeySight(), []);
  /** Smoothed visibility. Only the night course starts dark. */
  const levels = useRef<number[]>(platforms.map(() => (night ? 0 : 1)));

  // slide, wobble, drop and light platforms from the same runtime the physics reads
  useFrame(({ camera }, rawDelta) => {
    const t = courseRuntime.time;
    const fade = 1 - Math.exp(-Math.min(rawDelta, 0.05) * FADE_RATE);
    if (!night) sight.aim(player, camera.position);
    platformGroups.current.forEach((group, i) => {
      if (!group) return;
      const p = platforms[i];
      let x = slideOffset(course, i, t);
      let y = liftOffset(course, i, t);
      const wobbleSince = courseRuntime.crumbling.get(i);
      if (wobbleSince !== undefined) {
        // shake harder the closer it is to giving way
        const urgency = Math.min(1, (t - wobbleSince) / CRUMBLE_DELAY);
        x += Math.sin(t * 60) * 0.04 * urgency;
      }
      const backAt = courseRuntime.fallenUntil.get(i);
      group.visible = true;
      if (backAt !== undefined) {
        const fallen = t - (backAt - CRUMBLE_DOWN_TIME);
        y = -fallen * fallen * FALL_SPEED;
        group.visible = y > -12; // gone once it's dropped well out of view
      }
      group.position.set(x, y, depthOffset(course,i,t));
      // Night keys and bell stones own their fade level and depth writes below.
      if (!night && p.behavior !== "bell") {
        const covered = sight.blockedBy(p, group.position);
        const level = levels.current[i];
        if (covered || level < 1) {
          const next = THREE.MathUtils.lerp(level, covered ? .12 : 1, fade);
          levels.current[i] = next > .995 ? 1 : next;
          fadeOverheadKey(group, levels.current[i]);
        }
      }

      // stepped on: glow (lit steps at night keep their light-driven intensity below)
      const top = tops.current[i];
      const down = pressed.current.has(p.midi);
      if (top) {
        const material = top.material as THREE.MeshStandardMaterial;
        material.emissive.copy(down ? PRESSED_GLOW[night ? "night" : "day"] : restGlow[i].colour);
        material.emissiveIntensity = down ? 0.6 : restGlow[i].intensity;
      }

      if (course.id === "symphony" && !anchorStar(i)) {
        const left = starWindow(i,t);
        const locked = i > 32 && courseRuntime.litStars < 4;
        // An outline precedes each landing. Only a full slab is solid.
        group.visible = !locked;
        group.children.forEach(child => {
          if (child instanceof THREE.LineSegments) child.visible = left <= 0 && starPreview(i,t);
          if (child instanceof THREE.Mesh) child.visible = left > 0;
        });
        if (top && left > 0 && left < .8) {
          const mat = top.material as THREE.MeshStandardMaterial;
          mat.emissive.set("#ff5824");
          mat.emissiveIntensity = .66+.28*Math.sin(t*22);
        }
        return;
      }
      if (course.id === "clockwork" && p.behavior === "slide") {
        const gear = gearState(course,i,t);
        group.visible = gear !== "retracted";
        if (top && gear === "warning") {
          const mat = top.material as THREE.MeshStandardMaterial;
          mat.emissive.set("#ff4508");
          mat.emissiveIntensity = .7+.28*Math.sin(t*14);
        }
      }
      if (p.behavior === "bell") {
        // bell stones shudder and glow as the toll nears, vanish on it, and come back
        const phase = bellPhase(i, t);
        const warn = phase >= 1 - BELL_GONE - BELL_WARN && phase < 1 - BELL_GONE;
        if (warn) group.position.x += Math.sin(t * 70) * 0.03;
        const level = (levels.current[i] += ((bellGone(course, i, t) ? 0 : 1) - levels.current[i]) * fade);
        group.children.forEach((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const material = child.material as THREE.MeshStandardMaterial;
          material.opacity = 0.06 + 0.94 * level;
          material.depthWrite = level > 0.9;
          if (child === top && !down) {
            material.emissive.copy(BELL_WARN_GLOW);
            material.emissiveIntensity = warn ? 0.5 : 0;
          }
        });
        return;
      }
      if (!night || alwaysLit(p)) return;
      // lit: full; in the grace window after the light leaves: half, as a warning; dark: gone
      const light = Math.max(0, beamLight(course, p.x, p.y, t));
      const want = isSolid(course, i) ? (light > 0 ? 1 : 0.5) : 0;
      const level = (levels.current[i] += (want - levels.current[i]) * fade);
      group.children.forEach((child) => {
        if (!(child instanceof THREE.Mesh)) return; // the outline stays as it is
        const material = child.material as THREE.MeshStandardMaterial;
        material.opacity = 0.04 + 0.96 * level;
        material.depthWrite = level > 0.9;
        material.emissiveIntensity = (down ? 0.6 : 0.15 + light * 0.55) * level;
      });
    });
  });
  const springRef = useKeySprings(
    platforms.length,
    (i) => platforms[i].y - PLATFORM_THICKNESS / 2,
    (i) => (pressed.current.has(platforms[i].midi) ? -0.06 : 0),
  );

  return (
    <group>
      {encore ? <EncoreScene course={course} /> : temple ? (
        <StormTemple course={course} />
      ) : night ? (
        <>
          <NightSky />
          <NightWater />
          {beams.map((beam, i) => (
            <Searchlight key={i} beam={beam} course={course} pool={poolTexture} />
          ))}
        </>
      ) : (
        <>
          <CloudDeck />
          <SkyDais />
          <SkyGardens />
          <AirMotes />
          <Clouds clouds={clouds} />
        </>
      )}

      {course.id === "lagoon" && platforms.map((p,i) => p.behavior === "slide" && (
        <mesh key={i} position={[p.x,p.y-.26,p.z]} rotation-z={Math.PI/2}>
          <cylinderGeometry args={[.025,.025,3.48,6]} />
          <meshBasicMaterial color="#ffe499" transparent opacity={.78} />
        </mesh>
      ))}
      {platforms.map((p, i) => {
        // on the night course, steps that come and go fade with the light (bell stones with the bell)
        const fading = (night && !alwaysLit(p)) || p.behavior === "bell";
        const lantern = night && !fading;
        const map = p.kind === "goal" ? null : atlas;
        const caseColor = p.kind === "goal" ? "#7a5418" : "#ffffff";
        return (
          <group
            key={i}
            ref={(el) => {
              platformGroups.current[i] = el;
            }}
          >
            {/* dark case under every step, so it reads against the sky like a piano key */}
            <mesh
              geometry={shapes[i].base}
              position={[p.x, p.y - PLATFORM_THICKNESS - CASE_THICKNESS / 2, p.z]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={caseColor} map={map} roughness={0.5} transparent={fading} opacity={fading && night ? 0 : 1}
                emissiveMap={map} emissive={map ? "#ffffff" : "#000000"} emissiveIntensity={map ? .36 : 0} />
            </mesh>
            <mesh
              ref={(el) => {
                springRef(i)(el);
                tops.current[i] = el;
              }}
              geometry={shapes[i].top}
              position={[p.x, p.y - PLATFORM_THICKNESS / 2, p.z]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={stepTint(course,p,i) ?? (p.behavior ? BEHAVIOR_COLORS[p.behavior] : (temple ? STONE_COLORS : COLORS)[p.kind])}
                map={map}
                emissiveMap={map}
                emissive={restGlow[i].colour}
                emissiveIntensity={restGlow[i].intensity}
                roughness={temple ? 0.82 : p.kind === "black" ? 0.33 : 0.46}
                metalness={p.kind === "goal" ? 0.3 : p.behavior === "bell" ? 0.5 : 0}
                transparent={fading}
                opacity={fading && night ? 0 : 1}
              />
            </mesh>
            {(fading && night) || (course.id === "symphony" && !anchorStar(i)) ? (
              // a faint outline in the dark, so you can learn the route before the light comes
              <lineSegments geometry={outlines[i]} position={[p.x, p.y + 0.012, p.z]}>
                <lineBasicMaterial color={night ? "#a4b6ff" : "#ffefa8"} transparent opacity={night ? .44 : .88} depthWrite={false} />
              </lineSegments>
            ) : null}
            {((course.id === "lagoon" && p.behavior && p.behavior !== "crumble") || (course.id === "clockwork" && p.behavior === "slide")) &&
              <MovingTrim p={p} index={i} course={course} />}
            {lantern && p.kind === "rest" ? <Lantern x={p.x - p.width / 2 + 0.2} y={p.y} z={p.z - p.depth / 2 + 0.2} /> : null}
          </group>
        );
      })}
      <Treasure {...goalSpots(course).treasure} kind={({ clouds: "gold", night: "star", ruins: "flame", lagoon: "tide", clockwork: "chrono", symphony: "maestro" } as const)[course.id]} crown={!rewardOwned} />
    </group>
  );
});
