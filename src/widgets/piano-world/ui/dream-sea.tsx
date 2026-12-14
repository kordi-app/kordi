"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { WhaleSculpt } from "@/entities/character/three";
import {
  DREAM_BOUNDS,
  JELLIES,
  JELLY_RADIUS,
  LOST_NOTES,
  TEACUP,
  dreamRuntime,
  isle,
} from "../engine/dream-sea";
import { hash } from "../engine/island";
import { DreamIsles, TREE, TREE_ROOTS, dreamMotes } from "./dream-isles";
import { mergeParts, paint, useBuilt } from "./island/shared";
import { useWorldMotion } from "./hooks/use-world-motion";

/**
 * The cat's dream: a sea of stars you walk on, islands holding dream things,
 * jellyfish lanterns, a moon lying on the water, and the whale, swimming
 * through it all — until you bring it its
 * notes and it comes to the summit to sing. Everything lights itself; the
 * palette is indigo, violet and silver.
 *
 * This file draws the sea, the dream things and the whale; the islands under
 * them and all their small detail are dream-isles.tsx.
 */

const STAR = "#ffe9a8";
const SILVER = "#dfe6ff";
const DEEP = "#141a46";

// ── the sea ──────────────────────────────────────────────────────────────────

/** A soft tide on the star sea, without a reflection pass or extra lights. */
function SeaSurface() {
  const reduced = useWorldMotion();
  const time = useRef({ value: 0 });
  const material = useBuilt(() => {
    const water = new THREE.MeshStandardMaterial({
      color: DEEP, emissive: "#0d1240", emissiveIntensity: 0.6, roughness: 0.31, metalness: 0.23,
      transparent: true, opacity: .78,
    });
    water.onBeforeCompile = (shader) => {
      shader.uniforms.uDreamTime = time.current;
      shader.vertexShader = `varying vec2 vDreamWater;
${shader.vertexShader}`.replace(
        "#include <begin_vertex>", `#include <begin_vertex>
vDreamWater = position.xy;`,
      );
      shader.fragmentShader = `varying vec2 vDreamWater; uniform float uDreamTime;
${shader.fragmentShader}`.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec2 p = vDreamWater;
        float longWave = sin(p.y * 1.34 + p.x * 0.24 + sin(p.x * 0.27 - uDreamTime * 0.18) - uDreamTime * 0.44);
        float crossWave = sin(p.x * 0.45 - p.y * 0.66 + uDreamTime * 0.34);
        float crest = smoothstep(0.33, 0.95, longWave * 0.63 + crossWave * 0.37);
        float broad = 0.5 + 0.5 * sin(p.x * 0.12 + p.y * 0.08);
        float tide = .36 * uDreamTime;
        float ridge = sin(p.y * 8.7 + longWave * 2.4 + sin(p.x * 1.7 + tide) - tide);
        float glints = smoothstep(.75,.99,ridge) * smoothstep(.1,.94,sin(p.x * 2.1 + p.y * 4.4 + tide));
        float trail = exp(-abs(p.x - 2.5 + 1.5 * longWave + crossWave) * .44);
        vec3 moonlight = mix(vec3(.04,.23,.4),vec3(.32,.16,.56),broad);
        totalEmissiveRadiance += vec3(.014,.065,.124) * crest * (.38 + broad * .62)
          + moonlight * (.11 + trail) * (.26 + glints);

        // Tiny lights gather along currents, fading independently of the player's wake.
        vec2 grid = (p + .14 * vec2(crossWave,longWave)) * 2.15;
        vec2 cell = floor(grid);
        float seed = fract(sin(dot(cell,vec2(41.73,27.31))) * 783.29);
        vec2 offset = vec2(seed,fract(seed * 37.2)) * .6 + .2;
        float d = length(fract(grid) - offset);
        float spark = 1. - smoothstep(.015,.068,d);
        float halo = 1. - smoothstep(.04,.32,d);
        float flicker = .55 + .45 * sin(uDreamTime * 1.27 + 31. * seed);
        totalEmissiveRadiance += vec3(.22,.96,1.) * (spark + .16 * halo)
          * flicker * smoothstep(.48,.84,seed) * (.12 + crest * .88);`,
      );
    };
    water.customProgramCacheKey = () => "dream-sea-tide";
    return water;
  });
  useFrame(({ clock }) => { if (!reduced.matches) time.current.value = clock.getElapsedTime(); });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, (DREAM_BOUNDS.zMin + DREAM_BOUNDS.zMax) / 2]}
      material={material} renderOrder={-1} receiveShadow>
      <circleGeometry args={[140, 64]} />
    </mesh>
  );
}

/** A silver shoal beneath the water. Each fish follows the tangent of its own ellipse. */
function Shoals() {
  const reduced = useWorldMotion();
  const ref = useRef<THREE.InstancedMesh>(null);
  const pose = useRef(new THREE.Object3D());
  const fish = useBuilt(() => {
    const pieces = [
      paint(new THREE.SphereGeometry(1, 12, 6).scale(.36, .1, .13), "#75edff"),
      paint(new THREE.SphereGeometry(1, 8, 5).scale(.16, .035, .042).translate(.08, .085, 0), "#effdff"),
    ];
    for (const side of [-1, 1]) {
      pieces.push(paint(new THREE.OctahedronGeometry(1).scale(.16, .027, .065)
        .rotateY(-side * .67).translate(-.39, 0, side * .073), "#87aaff"));
      pieces.push(paint(new THREE.OctahedronGeometry(1).scale(.12, .025, .06)
        .rotateY(side * .73).translate(-.02, 0, side * .15), "#9588ff"));
    }
    return mergeParts(pieces);
  });
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || (reduced.matches && mesh.instanceMatrix.version > 0)) return;
    const t = clock.elapsedTime;
    const obj = pose.current;
    for (let i = 0; i < mesh.count; i++) {
      const flock = Math.floor(i / 8);
      const angle = t * (.14 + .03 * flock) + flock * 2.6 + (i % 8) * .14 + hash(i, 34) * .06;
      const rx = 4.6 + hash(i, 2) * 2.8;
      const rz = 3.1 + hash(i, 3) * 1.6;
      obj.position.set(Math.cos(angle) * rx + (flock % 2 ? -1 : 1), -.48 - hash(i, 12) * .8,
        14 - flock * 10 + Math.sin(angle) * rz);
      obj.rotation.y = Math.atan2(-rz * Math.cos(angle), -rx * Math.sin(angle)) + .12 * Math.sin(t * 5 + i);
      obj.scale.setScalar(.55 + hash(i, 6) * .82);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[fish, undefined, 32]} frustumCulled={false}>
    <meshBasicMaterial vertexColors />
  </instancedMesh>;
}

/**
 * Stars scattered on (just under) the sea's surface, twinkling, and motes of
 * light that lift off the islands and the water and fade. One cloud of points
 * and one shader for both: a star is a mote that doesn't rise.
 */
function SeaStars() {
  const geometry = useBuilt(() => {
    const stars = 1400;
    const motes = dreamMotes();
    const count = stars + motes.length;
    const positions = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const rise = new Float32Array(count);
    for (let i = 0; i < stars; i++) {
      const r = Math.sqrt(hash(i, 1)) * 90;
      const a = hash(i, 2) * Math.PI * 2;
      positions.set([Math.cos(a) * r, 0.02, Math.sin(a) * r - 10], i * 3);
    }
    motes.forEach((mote, k) => {
      positions.set([mote.x, mote.y, mote.z], (stars + k) * 3);
      rise[stars + k] = mote.rise;
    });
    for (let i = 0; i < count; i++) phase[i] = hash(i, 3) * Math.PI * 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("phase", new THREE.BufferAttribute(phase, 1));
    g.setAttribute("rise", new THREE.BufferAttribute(rise, 1));
    return g;
  });
  const material = useBuilt(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float phase;
          attribute float rise;
          uniform float time;
          varying float vTwinkle;
          void main() {
            float mote = step(0.001, rise);
            // a mote climbs its rise, swaying, over a quarter of a minute, in and out of sight
            float life = fract(time * 0.06 + phase);
            vec3 p = position + mote * vec3(sin(time * 0.6 + phase * 5.0) * 0.2, rise * life, cos(time * 0.5 + phase * 3.0) * 0.2);
            vTwinkle = (0.55 + 0.45 * sin(time * 1.7 + phase * 3.0)) * mix(1.0, sin(life * 3.14159), mote);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (2.0 + 2.5 * vTwinkle) * (60.0 / -mv.z) * mix(1.0, 0.6, mote);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vTwinkle;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            gl_FragColor = vec4(1.0, 0.95, 0.8, (1.0 - d * 2.0) * vTwinkle);
          }`,
      }),
  );
  const points = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    const shader = points.current?.material as THREE.ShaderMaterial | undefined;
    if (shader) shader.uniforms.time.value = clock.getElapsedTime();
  });
  return <points ref={points} geometry={geometry} material={material} />;
}

/** The moon lying on the water ahead, with a soft halo */
function Moons() {
  return (
    <group position={[0, 0.03, -78]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh position={[-16, 0, 0]}>
        <circleGeometry args={[7, 48]} />
        <meshBasicMaterial color="#fff6d8" toneMapped={false} transparent opacity={0.85} />
      </mesh>
      <mesh position={[-16, 0, -0.01]}>
        <circleGeometry args={[10, 48]} />
        <meshBasicMaterial color="#fff6d8" toneMapped={false} transparent opacity={0.12} />
      </mesh>
    </group>
  );
}

/** Rings that spread on the star sea where you walk */
function Wake({ player }: { player: THREE.Vector3 }) {
  const RINGS = 8;
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const state = useRef({ next: 0, last: new THREE.Vector3(), born: Array.from({ length: RINGS }, () => -Infinity) });
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const s = state.current;
    // a ring every half step while walking on the sea itself
    if (player.y < 0.05 && player.distanceTo(s.last) > 0.9) {
      s.last.copy(player);
      const i = s.next++ % RINGS;
      s.born[i] = t;
      rings.current[i]?.position.set(player.x, 0.04, player.z);
    }
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      const age = t - s.born[i];
      ring.visible = age < 1.6;
      if (!ring.visible) return;
      ring.scale.setScalar(0.3 + age * 1.6);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 * (1 - age / 1.6));
    });
  });
  return (
    <>
      {Array.from({ length: RINGS }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          ref={(m) => {
            rings.current[i] = m;
          }}
        >
          <ringGeometry args={[0.85, 1, 40]} />
          <meshBasicMaterial color={SILVER} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

// ── islands and the dream things on them ─────────────────────────────────────

/** The rays are part of the shell itself: raised nacre ribs carry
 * all the way to its scalloped lip. Both halves share one geometry. */
function scallopGeometry() {
  const geometry = new THREE.SphereGeometry(1, 72, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  const positions = geometry.getAttribute("position");
  const colors = new Float32Array(positions.count * 3);
  const pale = new THREE.Color("#fbecf0");
  const rose = new THREE.Color("#a86d9d");
  const shade = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const angle = Math.atan2(z, x);
    const edge = 1 - y;
    const rib = Math.cos(angle * 9) ** 4;
    const rim = 1 + (rib - 0.35) * 0.16 * edge * edge;
    positions.setXYZ(i, x * 1.9 * rim, y * (0.48 + rib * edge * 0.15), z * (1.45 + z * 0.2) * rim);
    shade.copy(pale).lerp(rose, edge * (0.58 - 0.32 * rib));
    shade.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A giant scallop shell, lid lifted, lit from inside. */
function Shell() {
  const lid = useRef<THREE.Group>(null);
  const shell = useBuilt(scallopGeometry);
  const i = isle("shell");
  useFrame(({ clock }) => {
    if (lid.current) lid.current.rotation.x = -0.75 - Math.sin(clock.getElapsedTime() * 0.6) * 0.15;
  });
  const half = (
    <mesh geometry={shell}>
      <meshStandardMaterial vertexColors emissive="#e1a0c5" emissiveIntensity={0.16} roughness={0.31} side={THREE.DoubleSide} />
    </mesh>
  );
  return (
    <group position={[i.x, i.top, i.z - 0.6]}>
      <group rotation={[Math.PI, 0, 0]} position={[0, 0.05, 0]}>
        {half}
      </group>
      <group ref={lid} position={[0, 0.1, -1.4]}>
        <group position={[0, 0, 1.4]}>{half}</group>
      </group>
      <pointLight color="#ffd6ee" intensity={10} distance={6} position={[0, 0.8, 0.6]} />
    </group>
  );
}

/** A teacup on its saucer, tea you can stand on, steam curling up */
function Teacup() {
  const steam = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    steam.current?.children.forEach((puff, k) => {
      const age = (t * 0.35 + k / 5) % 1;
      puff.position.set(Math.sin(t + k * 1.7) * 0.4 * age, age * 2.6, Math.cos(t * 0.8 + k) * 0.3 * age);
      puff.scale.setScalar(0.25 + age * 0.5);
      ((puff as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - age);
    });
  });
  const { saucer, cup } = TEACUP;
  const cupHeight = cup.top - saucer.top;
  const china = useBuilt(() => new THREE.LatheGeometry([
    [cup.r * 0.73, 0], [cup.r * 0.75, 0.08], [cup.r * 0.85, cupHeight * 0.27],
    [cup.r * 0.95, cupHeight * 0.65], [cup.r, cupHeight - 0.035],
    [cup.r * 0.985, cupHeight], [cup.r * 0.94, cupHeight - 0.02], [cup.r * 0.92, cupHeight - 0.14],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 64));
  return (
    <group position={[TEACUP.x, 0, TEACUP.z]}>
      <mesh position={[0, saucer.top - 0.08, 0]}>
        <cylinderGeometry args={[saucer.r, saucer.r * 0.7, 0.16, 40]} />
        <meshStandardMaterial color="#f4f2ff" emissive="#c9c4ff" emissiveIntensity={0.2} roughness={0.25} />
      </mesh>
      <mesh geometry={china} position={[0, saucer.top, 0]}>
        <meshStandardMaterial color="#f4f2ff" emissive="#c9c4ff" emissiveIntensity={0.2} roughness={0.24} />
      </mesh>
      <mesh position={[0, cup.top - 0.018, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[cup.r * 0.98, 0.022, 8, 64]} />
        <meshStandardMaterial color="#e8ba6c" emissive="#815c32" emissiveIntensity={0.16} metalness={0.48} roughness={0.32} />
      </mesh>
      <mesh position={[0, saucer.top + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[saucer.r * 0.85, saucer.r * 0.88, 64]} />
        <meshStandardMaterial color="#a996cc" emissive="#75649e" emissiveIntensity={0.23} roughness={0.34} />
      </mesh>
      <mesh position={[0, cup.top - 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[cup.r * 0.97, 40]} />
        <meshStandardMaterial color="#b07a4a" emissive="#5a3418" emissiveIntensity={0.35} roughness={0.15} />
      </mesh>
      {/* the handle */}
      <mesh position={[cup.r * 0.91, saucer.top + cupHeight * 0.56, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1.23, 1, 1]}>
        <torusGeometry args={[0.39, 0.087, 10, 30, Math.PI]} />
        <meshStandardMaterial color="#f4f2ff" roughness={0.25} />
      </mesh>
      <group ref={steam} position={[0, cup.top, 0]}>
        {Array.from({ length: 5 }, (_, k) => (
          <mesh key={k}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshBasicMaterial color="#e8ecff" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** A tree growing upside down: its crown rests on the island, its roots reach up into the dark */
function UpsideDownTree() {
  return (
    <group position={[TREE.x, isle("tree").top, TREE.z]}>
      {/* the crown, a cloud of leaves on the ground */}
      {[
        [0, 0.55, 0, 1.0],
        [0.7, 0.4, 0.3, 0.7],
        [-0.6, 0.45, -0.2, 0.75],
        [0.1, 0.35, -0.7, 0.65],
      ].map(([x, y, z, r], k) => (
        <mesh key={k} position={[x, y, z]}>
          <sphereGeometry args={[r, 14, 10]} />
          <meshStandardMaterial color={k % 2 ? "#6179b7" : "#7695ce"} emissive="#3a54b8" emissiveIntensity={0.23} roughness={0.83} />
        </mesh>
      ))}
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.14, 0.26, 2.6, 8]} />
        <meshStandardMaterial color="#6b5a8c" roughness={0.9} />
      </mesh>
      {/* roots fanning out at the top (dream-isles.tsx hangs a light on each tip) */}
      {TREE_ROOTS.map(({ a, tilt, length }) => (
        <group key={a} position={[0, TREE.crownTop, 0]} rotation={[0, a, tilt]}>
          <mesh position={[0, length / 2, 0]}>
            <cylinderGeometry args={[0.03, 0.09, length, 6]} />
            <meshStandardMaterial color="#6b5a8c" roughness={0.9} />
          </mesh>
        </group>
      ))}
      {/* the branch the note hangs from: out from the trunk to just above it */}
      <mesh position={[1.05, 2.75, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.07, 2.1, 6]} />
        <meshStandardMaterial color="#6b5a8c" roughness={0.9} />
      </mesh>
    </group>
  );
}

/** A crescent moon lantern on a post */
function MoonLantern() {
  const i = isle("moon");
  return (
    <group position={[i.x, i.top, i.z]}>
      <mesh position={[-0.9, 1.3, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 2.6, 8]} />
        <meshStandardMaterial color="#8a86b8" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.15, 0]} rotation={[0, 0, 0.5]}>
        <torusGeometry args={[0.85, 0.16, 12, 40, Math.PI * 1.3]} />
        <meshBasicMaterial color="#fff2b8" toneMapped={false} />
      </mesh>
      <pointLight color="#fff2b8" intensity={14} distance={8} position={[0, 1.2, 0]} />
    </group>
  );
}

/** Jellyfish lanterns: a glowing bell with trailing tentacles, bobbing on the dark */
function Jellies() {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    group.current?.children.forEach((jelly, k) => {
      const j = JELLIES[k];
      // only a breath of bob: the step you land on is where it looks to be
      jelly.position.y = j.top + Math.sin(t * 1.3 + k) * 0.05;
      jelly.scale.set(1 + Math.sin(t * 2.6 + k) * 0.04, 1, 1 + Math.sin(t * 2.6 + k) * 0.04);
    });
  });
  return (
    <group ref={group}>
      {JELLIES.map((j, k) => (
        <group key={k} position={[j.x, j.top, j.z]}>
          <mesh>
            <sphereGeometry args={[JELLY_RADIUS * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial
              color="#c8b8ff"
              emissive={k % 2 ? "#ff9ce0" : "#9fd8ff"}
              emissiveIntensity={0.9}
              transparent
              opacity={0.75}
              roughness={0.2}
              side={THREE.DoubleSide}
            />
          </mesh>
          {Array.from({ length: 5 }, (_, n) => {
            const a = (n / 5) * Math.PI * 2;
            return (
              <mesh key={n} position={[Math.cos(a) * 0.4, -0.6, Math.sin(a) * 0.4]}>
                <cylinderGeometry args={[0.02, 0.01, 1.1, 4]} />
                <meshBasicMaterial color="#d8ccff" transparent opacity={0.5} />
              </mesh>
            );
          })}
        </group>
      ))}
    </group>
  );
}

// ── the lost notes ───────────────────────────────────────────────────────────

/** A glowing eighth note: head, stem and flag */
function NoteGlyph() {
  return (
    <group>
      <mesh rotation={[0, 0, 0.4]} scale={[1.25, 0.9, 0.7]}>
        <sphereGeometry args={[0.16, 14, 10]} />
        <meshBasicMaterial color={STAR} toneMapped={false} />
      </mesh>
      <mesh position={[0.17, 0.32, 0]}>
        <boxGeometry args={[0.045, 0.62, 0.045]} />
        <meshBasicMaterial color={STAR} toneMapped={false} />
      </mesh>
      <mesh position={[0.28, 0.5, 0]} rotation={[0, 0, -0.7]}>
        <boxGeometry args={[0.24, 0.05, 0.045]} />
        <meshBasicMaterial color={STAR} toneMapped={false} />
      </mesh>
    </group>
  );
}

function LostNotes() {
  const notes = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    LOST_NOTES.forEach((note, i) => {
      const g = notes.current[i];
      if (!g) return;
      g.visible = !dreamRuntime.found[i];
      g.position.set(note.x, note.y - 0.3 + Math.sin(t * 1.8 + i) * 0.1, note.z);
      g.rotation.y = t * 1.2 + i;
    });
  });
  return (
    <>
      {LOST_NOTES.map((note, i) => (
        <group
          key={i}
          ref={(g) => {
            notes.current[i] = g;
          }}
        >
          <NoteGlyph />
          <pointLight color={STAR} intensity={4} distance={4} />
        </group>
      ))}
    </>
  );
}

// ── the whale ────────────────────────────────────────────────────────────────

/** Where the whale hovers to sing, beside the summit */
/** behind the summit (away from the camera), so it faces you across the stones without filling the view */
const SUMMIT = isle("summit");

/**
 * The whale: swims a wide loop through the sea of stars, rising out of it and
 * diving back in. Once it has its notes it comes to the summit and sings,
 * notes streaming from it.
 */
/** The whale swims this high (centre), above the low isles' things */
const WHALE_CRUISE = { y: 6, sway: 1.5 };
/**
 * It keeps clear of you on screen: of you, and of the stretch between you and
 * the camera (which looks on from behind, +z: DEFAULT_CAMERA in regions.ts), so
 * it never swims across your view of Kordi. It goes round instead.
 */
const WHALE_CLEARANCE = { radius: 9, towardCamera: 14 };

/** Push a point (in xz) out of the capsule from (x, z) to (x, z + length), radius r */
function keepOut(point: THREE.Vector3, x: number, z: number, length: number, r: number) {
  const qz = THREE.MathUtils.clamp(point.z, z, z + length);
  const dx = point.x - x;
  const dz = point.z - qz;
  const d = Math.hypot(dx, dz);
  if (d >= r) return;
  // dead centre: go round on the side it's heading for anyway
  const nx = d > 1e-3 ? dx / d : 1;
  const nz = d > 1e-3 ? dz / d : 0;
  point.x = x + nx * r;
  point.z = qz + nz * r;
}

function Whale({ player }: { player: THREE.Vector3 }) {
  const root = useRef<THREE.Group>(null);
  const stroke = useRef(0);
  const song = useRef<THREE.Group>(null);
  const state = useRef({ pos: new THREE.Vector3(30, 2, -10), look: new THREE.Vector3(), before: new THREE.Vector3() });
  useFrame(({ clock, size }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const s = state.current;
    const singing = dreamRuntime.sungAt > -Infinity;
    // In portrait it faces the player at three quarters, below the progress card.
    const wide = THREE.MathUtils.smoothstep(size.width / size.height, 0.6, 1.45);
    const want = singing
      ? s.look.set(SUMMIT.x + 0.65 + wide * 2.8, SUMMIT.top + 1.35 - wide * 0.85, SUMMIT.z - 10.5 + wide * 0.5)
      : s.look.set(Math.cos(t * 0.09) * 24, WHALE_CRUISE.y + Math.sin(t * 0.21) * WHALE_CRUISE.sway, Math.sin(t * 0.09) * 18 - 10);
    if (!singing) keepOut(want, player.x, player.z, WHALE_CLEARANCE.towardCamera, WHALE_CLEARANCE.radius);
    const before = s.before.copy(s.pos);
    s.pos.lerp(want, 1 - Math.exp(-dt * (singing ? 0.8 : 3)));
    if (root.current) {
      root.current.position.copy(s.pos);
      const vx = s.pos.x - before.x;
      const vz = s.pos.z - before.z;
      if (!singing && Math.hypot(vx, vz) > 1e-4) root.current.rotation.y = Math.atan2(vx, vz);
      if (singing) {
        const yaw = 0.57 - wide * (Math.PI / 2 + 0.57);
        const turn = yaw - root.current.rotation.y;
        root.current.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 1.5));
      }
      root.current.rotation.x = Math.sin(t * 0.21) * 0.15;
    }
    stroke.current += dt * (singing ? 1.6 : 1.1);
    if (song.current) {
      song.current.visible = singing;
      song.current.children.forEach((note, k) => {
        const age = (t * 0.4 + k / 6) % 1;
        note.position.set(Math.sin(k * 2.1 + t) * age * 2, 2.6 + age * 5, Math.cos(k * 1.3) * age * 2);
        note.scale.setScalar(1.2 * (1 - age * 0.6));
      });
    }
  });
  return (
    <group ref={root} scale={1.9}>
      <WhaleSculpt stroke={stroke} />
      <group ref={song} visible={false}>
        {Array.from({ length: 6 }, (_, k) => (
          <group key={k}>
            <NoteGlyph />
          </group>
        ))}
      </group>
      <pointLight color="#9fb8ff" intensity={20} distance={18} />
    </group>
  );
}

export function DreamSea({ player }: { player: THREE.Vector3 }) {
  return (
    <group>
      <SeaSurface />
      <Shoals />
      <SeaStars />
      <Moons />
      <Wake player={player} />
      <DreamIsles />
      <Shell />
      <Teacup />
      <UpsideDownTree />
      <MoonLantern />
      <Jellies />
      <LostNotes />
      <Whale player={player} />
      <hemisphereLight args={["#8fa6ff", "#1a1f52", 0.6]} />
    </group>
  );
}
