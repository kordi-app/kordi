"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DRUMS } from "../../engine/island";
import { GOLD, sinceHit, useBuilt } from "./shared";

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
  const geometry = new THREE.LatheGeometry(profile, 48);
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
    const seam = Math.pow(Math.abs(Math.cos(angle * 6)), 16);
    const grain = 0.5 + Math.sin(angle * 17 + Math.sin(v * 4.5) * 0.55) * 0.5;
    tone.copy(amber).lerp(walnut, 0.14 + seam * 0.23 + grain * 0.13 + (1 - v) * 0.18);
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * The drum head, flat on the ground plane, unit radius: vertex colours give it
 * a darker reinforcing dot in the middle and a shaded edge under the hoop.
 */
function skinGeometry() {
  const RINGS = 24;
  const geometry = new THREE.RingGeometry(0, 1, 40, RINGS).rotateX(-Math.PI / 2);
  const pale = new THREE.Color("#f8e7c4");
  const hide = new THREE.Color("#b87e4b");
  const tone = new THREE.Color();
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getZ(i));
    const centre = 1 - THREE.MathUtils.smoothstep(r, 0.2, 0.29);
    const rim = THREE.MathUtils.smoothstep(r, 0.83, 1);
    const fibre = (Math.cos(position.getX(i) * 67 + position.getZ(i) * 42) + 1) * 0.015 * Math.min(1, r * 2);
    tone.copy(pale).lerp(hide, 0.05 + centre * 0.34 + rim * 0.38 + fibre);
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Thin hoops: unit radius, flat; scaled to each drum's rim */
const hoopGeometry = () => new THREE.TorusGeometry(1, 0.035, 8, 48).rotateX(Math.PI / 2);

export function DrumValley() {
  const shell = useBuilt(shellGeometry);
  const skin = useBuilt(skinGeometry);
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
      [drum.top - 0.04, 0.06].forEach((y, k) => {
        hoops.current?.setMatrixAt(i * 2 + k, m.compose(p.set(drum.x, y, drum.z), q.identity(), s.set(drum.r * 1.025, 1, drum.r * 1.025)));
      });
      const rodLength = drum.top - 0.12;
      for (let k = 0; k < RODS; k++) {
        const a = ((k + 0.5) / RODS) * Math.PI * 2;
        const cx = Math.cos(a);
        const cz = Math.sin(a);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a);
        rods.current?.setMatrixAt(
          i * RODS + k,
          m.compose(p.set(drum.x + cx * drum.r * 1.05, drum.top / 2, drum.z + cz * drum.r * 1.05), q, s.set(1, rodLength, 1)),
        );
        // the lug: a little bevelled block on the shell's belly
        const lugHeight = Math.min(0.24, drum.top * 0.32);
        lugs.current?.setMatrixAt(
          i * RODS + k,
          m.compose(p.set(drum.x + cx * drum.r * 1.045, drum.top / 2, drum.z + cz * drum.r * 1.045), q, s.set(0.07, lugHeight, 0.13)),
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
            position={[0, drum.top + SKIN_LIFT, 0]}
            scale={[drum.r * 0.98, 1, drum.r * 0.98]}
            receiveShadow
          >
            <meshStandardMaterial vertexColors emissive="#fff4d6" emissiveIntensity={0} roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* all the drums' hoops, rods and lugs: three draw calls */}
      <instancedMesh ref={hoops} args={[hoop, undefined, DRUMS.length * 2]} castShadow>
        <meshStandardMaterial color={GOLD} metalness={0.45} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={rods} args={[undefined, undefined, DRUMS.length * RODS]}>
        <cylinderGeometry args={[0.018, 0.018, 1, 5]} />
        <meshStandardMaterial color="#d9d2c2" metalness={0.6} roughness={0.3} />
      </instancedMesh>
      <instancedMesh ref={lugs} args={[lug, undefined, DRUMS.length * RODS]}>
        <meshStandardMaterial color="#efe6d0" metalness={0.55} roughness={0.28} />
      </instancedMesh>
    </group>
  );
}
