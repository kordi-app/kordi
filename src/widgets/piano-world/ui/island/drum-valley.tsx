"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ImprovedNoise } from "three/examples/jsm/math/ImprovedNoise.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DRUMS } from "../../engine/island";
import { sinceHit, useBuilt } from "./shared";

/** The skin is lifted a hair above the lip at rest. */
const SKIN_LIFT = 0.015;
/** Tension rods (and the lugs holding them) round each shell */
const RODS = 8;

/**
 * A drum shell of unit radius and height: a gentle barrel bulge, a bevelled
 * foot and a rolled bearing edge under the skin. Scaled per drum (the widest
 * point stays within the drum's collision circle's old 4% overhang).
 */
function shellGeometry() {
  const profile = [
    [1.035, 0],
    [1.04, 0.035],
    [1.005, 0.09],
    [1.022, 0.3],
    [1.03, 0.5],
    [1.022, 0.7],
    [1.005, 0.9],
    [1.02, 0.955],
    [0.985, 1],
    [0.92, 0.995],
    [0.92, 0.77],
    [0, 0.77],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, 72);
  const uv = geometry.getAttribute("uv");
  const colors = new Float32Array(uv.count * 3);
  const tone = new THREE.Color();
  const amber = new THREE.Color("#ffddb0");
  const walnut = new THREE.Color("#805331");
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    // Twelve staves, each with a soft highlight and a seam. Keep the
    // colour in the mesh so the same shell can be tinted for every drum.
    const angle = u * Math.PI * 2;
    const seam = Math.pow(Math.abs(Math.cos(angle * 6)), 20);
    const grain = 0.5 + Math.sin(angle * 17 + Math.sin(v * 4.5) * 0.55) * 0.5;
    tone.copy(amber).lerp(walnut, 0.09 + seam * 0.58 + grain * 0.19 + (1 - v) * 0.11);
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** One hide shared by the nine heads, turned differently on each shell. */
function hideTexture() {
  const size = 192;
  const pixels = new Uint8Array(size * size * 4);
  const noise = new ImprovedNoise();
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (2 * (col + 0.5)) / size - 1;
      const y = (2 * (row + 0.5)) / size - 1;
      const r = Math.hypot(x, y);
      const angle = Math.atan2(y, x);
      const marbling = noise.noise(x * 4, y * 5, 4.3) + 0.45 * noise.noise(x * 13, y * 16, 1.7);
      const grain = noise.noise(x * 29, y * 58, 2.1);
      const wear = Math.exp(-13 * ((x + 0.09) ** 2 + 1.25 * (y - 0.04) ** 2));
      const edge = THREE.MathUtils.smoothstep(r + marbling * 0.018, 0.67, 1);
      // The hide puckers most where the tension bolts draw it over the hoop.
      const fold = Math.pow(0.5 + 0.5 * Math.cos(RODS * angle + Math.sin(5 * angle)), 5);
      const shade = 0.15 + 0.15 * marbling + 0.065 * grain + 0.31 * wear + edge * (0.30 + 0.24 * fold);
      const i = (row * size + col) * 4;
      pixels[i] = 250 - 52 * shade;
      pixels[i + 1] = 231 - 90 * shade;
      pixels[i + 2] = 196 - 112 * shade;
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** A stepped brass hoop with a dark rolled underside and a polished crown. */
function hoopGeometry() {
  const profile = [
    [0.946, -0.04, "#714424"],
    [1.018, -0.05, "#704022"],
    [1.044, -0.032, "#a46b36"],
    [1.047, 0.015, "#c48946"],
    [1.037, 0.032, "#ffda89"],
    [0.986, 0.032, "#e7b669"],
    [0.966, 0.012, "#84552f"],
    [0.946, -0.04, "#714424"],
  ] as const;
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64);
  const colors = profile.map(([, , color]) => new THREE.Color(color));
  const count = geometry.attributes.position.count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors[i % colors.length].toArray(values, i * 3);
  geometry.setAttribute("color", new THREE.BufferAttribute(values, 3));
  return geometry;
}

/** Bolt shaft and hex heads turn and scale together in a single instance. */
function boltGeometry() {
  const profile = [
    [0.023, -0.5], [0.053, -0.47], [0.053, -0.36], [0.024, -0.33],
    [0.024, 0.34], [0.063, 0.36], [0.063, 0.47], [0.053, 0.5], [0, 0.5],
  ];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 6);
}

export function DrumValley() {
  const shell = useBuilt(shellGeometry);
  const skin = useBuilt(() => new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2));
  const hide = useBuilt(hideTexture);
  const bolt = useBuilt(boltGeometry);
  const hoop = useBuilt(hoopGeometry);
  const lug = useBuilt(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.2));
  const skins = useRef<(THREE.Mesh | null)[]>([]);
  const hoops = useRef<THREE.InstancedMesh>(null);
  const rods = useRef<THREE.InstancedMesh>(null);
  const lugs = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    DRUMS.forEach((drum, i) => {
      // a top and a bottom hoop
      [drum.top, 0.052].forEach((y, k) => {
        hoops.current?.setMatrixAt(i * 2 + k, m.compose(p.set(drum.x, y, drum.z), q.identity(), s.set(drum.r, 1, drum.r)));
      });
      const rodLength = drum.top - 0.034;
      for (let k = 0; k < RODS; k++) {
        const a = ((k + 0.5) / RODS) * Math.PI * 2;
        const cx = Math.cos(a);
        const cz = Math.sin(a);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a);
        rods.current?.setMatrixAt(
          i * RODS + k,
          m.compose(p.set(drum.x + cx * drum.r * 1.043, drum.top / 2 + 0.035, drum.z + cz * drum.r * 1.043), q, s.set(1, rodLength, 1)),
        );
        // the lug: a little bevelled block on the shell's belly
        const lugHeight = Math.min(0.24, drum.top * 0.32);
        lugs.current?.setMatrixAt(
          i * RODS + k,
          m.compose(p.set(drum.x + cx * drum.r * 1.045, drum.top / 2, drum.z + cz * drum.r * 1.045), q, s.set(0.10, lugHeight, 0.17)),
        );
      }
    });
    for (const mesh of [hoops.current, rods.current, lugs.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  useFrame(({ clock }) => {
    const now = clock.getElapsedTime();
    DRUMS.forEach((drum, i) => {
      const head = skins.current[i];
      if (!head) return;
      const t = sinceHit(`drum:${i}`, now);
      const thump = t < 0.5 ? Math.exp(-t * 10) : 0;
      const r = drum.r * 0.98 * (1 + thump * 0.05);
      head.scale.set(r, 1, r);
      head.position.y = drum.top + SKIN_LIFT - thump * 0.08;
      (head.material as THREE.MeshStandardMaterial).emissiveIntensity = thump * 0.5;
    });
  });

  return (
    <group>
      {DRUMS.map((drum, i) => (
        <group key={i} position={[drum.x, 0, drum.z]}>
          <mesh geometry={shell} scale={[drum.r, drum.top, drum.r]} castShadow receiveShadow>
            <meshStandardMaterial color={drum.color} vertexColors roughness={0.46} metalness={0.03} />
          </mesh>
          <mesh
            ref={(el) => {
              skins.current[i] = el;
            }}
            geometry={skin}
            rotation={[0, (i * Math.PI) / 4, 0]}
            position={[0, drum.top + SKIN_LIFT, 0]}
            scale={[drum.r * 0.98, 1, drum.r * 0.98]}
            receiveShadow
          >
            <meshStandardMaterial map={hide} emissive="#fff4d6" emissiveIntensity={0} roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* all the drums' hoops, rods and lugs: three draw calls */}
      <instancedMesh ref={hoops} args={[hoop, undefined, DRUMS.length * 2]} castShadow>
        <meshStandardMaterial vertexColors metalness={0.42} roughness={0.32} />
      </instancedMesh>
      <instancedMesh ref={rods} args={[bolt, undefined, DRUMS.length * RODS]}>
        <meshStandardMaterial color="#d9d2c2" metalness={0.6} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={lugs} args={[lug, undefined, DRUMS.length * RODS]}>
        <meshStandardMaterial color="#bd915e" metalness={0.55} roughness={0.28} />
      </instancedMesh>
    </group>
  );
}
