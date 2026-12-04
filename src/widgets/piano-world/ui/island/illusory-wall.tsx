"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ILLUSORY_REVEAL, ILLUSORY_WALL } from "../../engine/cave";
import { CLIFF } from "../../engine/island";
import { hash, useBuilt } from "./shared";

const SHIMMER_COUNT = 36;
/** From this close the stars in the cave mouth's dark glint even without the crown */
const MOUTH_GLINT_REACH = 14;

/**
 * The illusory wall, seen from the island. The mouth itself is part of the
 * cliff (harp-falls.tsx); what's here is the stars in its dark: a faint glint
 * when you're close, and a shimmer over the rock if you wear the cosmic crown.
 */
export function IllusoryWall({ player, crowned }: { player: THREE.Vector3; crowned: boolean }) {
  const points = useRef<THREE.Points>(null);
  const geometry = useBuilt(() => {
    const g = new THREE.BufferGeometry();
    const positions = new Float32Array(SHIMMER_COUNT * 3);
    for (let i = 0; i < SHIMMER_COUNT; i++) {
      positions[i * 3] = (hash(i, 31) - 0.5) * ILLUSORY_WALL.width;
      positions[i * 3 + 1] = 0.2 + hash(i, 32) * 3;
      positions[i * 3 + 2] = hash(i, 33) * 0.06;
    }
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  });
  const material = useBuilt(
    () =>
      new THREE.PointsMaterial({
        color: "#d9ccff",
        size: 0.12,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
  );
  useFrame(({ clock }) => {
    const d = Math.hypot(player.x - ILLUSORY_WALL.x, player.z - ILLUSORY_WALL.z);
    const near = crowned ? THREE.MathUtils.smoothstep(ILLUSORY_REVEAL - d, 0, ILLUSORY_REVEAL - 2) : 0;
    // without the crown the stars asleep in the mouth's dark still glint, faintly, when you're close
    const idle = THREE.MathUtils.smoothstep(MOUTH_GLINT_REACH - d, 0, 4) * 0.22;
    const p = points.current;
    if (!p) return;
    const level = Math.max(near, idle);
    (p.material as THREE.PointsMaterial).opacity = level * (0.55 + 0.35 * Math.sin(clock.getElapsedTime() * 2.1));
    p.visible = level > 0.01;
  });
  return (
    <points ref={points} geometry={geometry} material={material} position={[ILLUSORY_WALL.x, 0, CLIFF.front + 0.05]} visible={false} />
  );
}
