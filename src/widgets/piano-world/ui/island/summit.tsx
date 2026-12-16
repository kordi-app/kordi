"use client";

import * as THREE from "three";
import { SPRING } from "../../engine/summit-water";
import { useBuilt } from "./shared";
import { springBasin } from "./summit-mesh";
import { Water } from "./water";

// Water keys its shader material by this tuple. Keep the current sky lighting
// when a cast updates the fishing collection and the island renders again.
const SPRING_SHORE: [number, number, number, number] = [SPRING.x, SPRING.z, SPRING.rx, SPRING.z - SPRING.rz];

export function Summit() {
  const basin = useBuilt(springBasin);
  const land = useBuilt(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }));
  const surface = useBuilt(() => new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2).scale(SPRING.rx, 1, SPRING.rz));
  return (
    <group name="Harp summit">
      <mesh geometry={basin} material={land} castShadow receiveShadow />
      <Water
        kind="pool"
        geometry={surface}
        shore={SPRING_SHORE}
        position={[SPRING.x, SPRING.level, SPRING.z]}
      />
    </group>
  );
}
