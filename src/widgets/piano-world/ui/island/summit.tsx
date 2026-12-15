"use client";

import * as THREE from "three";
import { SPRING } from "../../engine/summit-water";
import { useBuilt } from "./shared";
import { springBasin } from "./summit-mesh";
import { Water } from "./water";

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
        shore={[SPRING.x, SPRING.z, SPRING.rx, SPRING.z - SPRING.rz]}
        position={[SPRING.x, SPRING.level, SPRING.z]}
      />
    </group>
  );
}
