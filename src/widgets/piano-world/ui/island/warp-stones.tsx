"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { type WarpStone } from "../../engine/island";
import { useTravelStoneMeshes } from "../travel-stone-assets";
import { mergeParts, useBuilt } from "./shared";

const AWAKE = new THREE.Color("#7fd8ff");
const ASLEEP = new THREE.Color("#6a6878");
const STONE_TONES: Record<WarpStone["id"], string> = {
  plaza: "#828899",
  drums: "#aa817d",
  tower: "#9297b3",
  pipes: "#829380",
  falls: "#728c9c",
};
/** The monolith is a slightly flattened square spire: this deep for its width */
const DEPTH_SCALE = 0.62;
const lathe = (points: number[][], segments: number) =>
  new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
    Math.PI / segments, // a flat face to the front
  );

/** A low octagonal plinth with a bevelled step (no taller than the old slab). */
const plinthGeometry = () =>
  lathe(
    [
      [1.27, 0],
      [1.25, 0.12],
      [1.19, 0.17],
      [1.02, 0.18],
      [0.99, 0.27],
      [0.93, 0.3],
      [0, 0.3],
    ],
    8,
  );

/** The standing stone: a subtle inset foot and rounded shoulder courses.
 * The front face between them stays on its original slope for the note. */
function monolithGeometry() {
  const geometry = lathe([
    [0.58, 0.25], [0.575, 0.32],
    [0.568, 0.43], [0.55, 0.69], [0.52, 1.12], [0.497, 1.46],
    [0.47, 1.86], [0.44, 1.93], [0.405, 2.015], [0.31, 2.095], [0, 2.22],
  ], 4).scale(1, 1, DEPTH_SCALE);
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const shade = new THREE.Color();
  const ash = new THREE.Color("#e3dfdc");
  const umber = new THREE.Color("#8a808a");
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const mineral = 0.52 + Math.sin(x * 7 + y * 3 + z * 5) * 0.14;
    shade.copy(umber).lerp(ash, mineral + THREE.MathUtils.smoothstep(y, 0.2, 2.2) * 0.3);
    shade.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Everything that glows with the stone, as one geometry: a ♪ carved into the
 * front face and a ring inlaid in the plinth's top step.
 */
function glyphGeometry() {
  const head = new THREE.Shape().absellipse(-0.07, 0, 0.12, 0.085, 0, Math.PI * 2, false, -0.35);
  const stem = new THREE.Shape();
  stem.moveTo(0.035, 0);
  stem.lineTo(0.075, 0);
  stem.lineTo(0.075, 0.52);
  stem.lineTo(0.035, 0.52);
  stem.closePath();
  const flag = new THREE.Shape();
  flag.moveTo(0.075, 0.52);
  flag.quadraticCurveTo(0.2, 0.42, 0.22, 0.26);
  flag.quadraticCurveTo(0.18, 0.38, 0.075, 0.42);
  flag.closePath();
  // the front face leans back a hair as the stone tapers
  const faceZ = 0.58 * Math.SQRT1_2 * DEPTH_SCALE;
  const lean = Math.atan2((0.58 - 0.47) * Math.SQRT1_2 * DEPTH_SCALE, 1.61);
  const note = new THREE.ShapeGeometry([head, stem, flag], 6)
    .translate(0, -0.2, 0)
    .rotateX(-lean)
    .translate(0, 1.25, faceZ - Math.tan(lean) * 1.0 + 0.012);
  const inlay = new THREE.RingGeometry(0.72, 0.77, 36).rotateX(-Math.PI / 2).translate(0, 0.302, 0);
  const ticks = Array.from({ length: 8 }, (_, i) => {
    const angle = i * Math.PI / 4;
    return new THREE.PlaneGeometry(0.035, 0.08).rotateX(-Math.PI / 2)
      .translate(0, 0.303, 0.84).rotateY(angle);
  });
  return mergeParts([note, inlay, ...ticks]);
}

const AWAKEN_SECONDS = 1.65;

export function WarpStoneMesh({
  stone,
  awake,
  awakeningAt,
}: {
  stone: WarpStone;
  awake: boolean;
  awakeningAt?: number;
}) {
  const models = useTravelStoneMeshes();
  const plinth = useBuilt(plinthGeometry);
  const monolith = useBuilt(monolithGeometry);
  const glyph = useBuilt(glyphGeometry);
  const runeShape = useBuilt(() => lathe([[0, -0.34], [0.19, -0.07], [0.245, 0.015], [0.175, 0.14], [0, 0.34]], 7));
  /** one glowing material for the rune, the carved note and the inlay */
  const glow = useBuilt(() => new THREE.MeshStandardMaterial({ color: ASLEEP, emissive: AWAKE, emissiveIntensity: 0.08, roughness: 0.3 }));
  useEffect(() => {
    glow.color.copy(awake ? AWAKE : ASLEEP);
  }, [glow, awake]);
  const rune = useRef<THREE.Mesh>(null);
  const wake = useRef(0);

  useFrame(({ clock }, delta) => {
    if (!rune.current) return;
    const now = clock.getElapsedTime();
    // ease in and out of waking rather than snapping
    wake.current += ((awake ? 1 : 0) - wake.current) * (1 - Math.exp(-delta * 4));
    const w = wake.current;
    const material = rune.current.material as THREE.MeshStandardMaterial; // the shared glow
    material.emissiveIntensity = 0.08 + w * (1.02 + Math.sin(now * 2.2 + stone.x) * 0.35);
    rune.current.rotation.y = now * (0.2 + w);
    // a slow hover, livelier when awake
    rune.current.position.y = 2.7 + Math.sin(now * 1.3 + stone.z) * (0.03 + w * 0.07);
    if (awakeningAt !== undefined) {
      const t = (performance.now() - awakeningAt) / 1000;
      if (t < AWAKEN_SECONDS) {
        const charge = THREE.MathUtils.smoothstep(t, 0, 0.42);
        const release = 1 - THREE.MathUtils.smoothstep(t, 0.42, 1.35);
        material.emissiveIntensity += 1.5 * charge * release;
        rune.current.position.y += 0.44 * charge * release;
      }
    }
  });

  return (
    <group position={[stone.x, 0, stone.z]}>
      <mesh geometry={models?.Warp_Plinth ?? plinth} receiveShadow>
        <meshStandardMaterial color="#cfc6b6" vertexColors={Boolean(models)} roughness={0.92} flatShading />
      </mesh>
      <mesh geometry={models?.Warp_Monolith ?? monolith} castShadow receiveShadow>
        <meshStandardMaterial color={STONE_TONES[stone.id]} vertexColors roughness={0.81} flatShading />
      </mesh>
      <mesh geometry={models?.Warp_Inlay ?? glyph} material={glow} />
      <mesh ref={rune} geometry={models?.Warp_Rune ?? runeShape} position={[0, 2.7, 0]} scale={[1, 1.35, 1]} material={glow} />
      {awakeningAt !== undefined ? <WarpResonance startedAt={awakeningAt} /> : null}
    </group>
  );
}

// The base answers the rune like a struck bell: two ripples travel across
// the ground while small flecks wind up the stone and dissolve into the rune.
const FLECKS = [0, 1, 2, 3, 4, 5, 6, 7];

function WarpResonance({ startedAt }: { startedAt: number }) {
  const effect = useRef<THREE.Group>(null);
  const flecks = useRef<THREE.Group>(null);
  const ring = useBuilt(() => new THREE.RingGeometry(0.965, 1, 48).rotateX(-Math.PI / 2));
  const crystal = useBuilt(() => new THREE.OctahedronGeometry(0.075));
  const material = useBuilt(() => new THREE.MeshBasicMaterial({
    color: "#ccf4ff",
    toneMapped: false,
  }));

  useFrame(() => {
    if (!effect.current || !flecks.current) return;
    const t = (performance.now() - startedAt) / 1000;
    effect.current.visible = t >= 0 && t < AWAKEN_SECONDS;
    if (!effect.current.visible) return;

    for (let i = 0; i < 2; i++) {
      const wave = effect.current.children[i] as THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
      const start = 0.4 + i * 0.21;
      const p = THREE.MathUtils.clamp((t - start) / 1.02, 0, 1);
      wave.visible = p > 0 && p < 1;
      wave.scale.setScalar(1.3 + (i === 0 ? 2.35 : 1.65) * p);
      wave.material.opacity = (i === 0 ? 0.72 : 0.43) * Math.min(p * 18, 1) * (1 - p) ** 2;
    }

    flecks.current.children.forEach((fleck, i) => {
      const p = THREE.MathUtils.clamp((t - i * 0.045) / 0.95, 0, 1);
      const angle = i * Math.PI / 4 + p * 2.5;
      const radius = 0.96 * (1 - p) + 0.08;
      fleck.position.set(Math.cos(angle) * radius, 0.32 + 2.65 * p, Math.sin(angle) * radius);
      const size = Math.sin(p * Math.PI);
      fleck.scale.set(size, size * 1.8, size);
    });
  });

  return (
    <group ref={effect} visible={false}>
      <mesh geometry={ring} position={[0, 0.04, 0]}>
        <meshBasicMaterial color="#8fe4ff" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={ring} position={[0, 0.05, 0]}>
        <meshBasicMaterial color="#d6f6ff" transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={flecks}>
        {FLECKS.map((i) => <mesh key={i} geometry={crystal} material={material} />)}
      </group>
    </group>
  );
}
