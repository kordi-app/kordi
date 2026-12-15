"use client";

import type * as THREE from "three";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { cargo, freight } from "../../engine/citadel";
import { useBuilt } from "../island/shared";
import { Headlands } from "./headlands";
import { weatheringMap } from "./weathering";
import { architecture } from "./architecture";
import { harbour, vessel } from "./harbour";
import { Workshop, brass, timber } from "./workshop";

function Freight() {
  const deck = useRef<THREE.Group>(null);
  useFrame(() => {
    if (deck.current) deck.current.position.y = cargo.fallsLift.y;
  });
  return (
    <group ref={deck} position={[freight.x, 0, freight.z]}>
      <mesh position-y={-0.16} castShadow receiveShadow>
        <cylinderGeometry args={[freight.radius, freight.radius, 0.32, 16]} />
        <meshStandardMaterial color={timber} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.015}>
        <ringGeometry args={[1.5, 1.6, 32]} />
        <meshStandardMaterial color={brass} />
      </mesh>
    </group>
  );
}

export default function Citadel() {
  const patina = useBuilt(weatheringMap);
  const built = useBuilt(() => {
    const b = new Workshop();
    architecture(b);
    harbour(b);
    vessel(b);
    return b.build(patina);
  });
  return (
    <group name="Windanchor Keep">
      <Headlands texture={patina} />
      <primitive object={built.group} />
      <mesh position-y={-0.38} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[320, 320]} />
        <meshStandardMaterial color="#3f5854" roughness={0.39} />
      </mesh>
      <Freight />
    </group>
  );
}
