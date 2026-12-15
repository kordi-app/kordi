"use client";

import type * as THREE from "three";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useForeground } from "../foreground";
import { useFrame } from "@react-three/fiber";
import { millrace } from "../../audio/millrace";
import { worldNow } from "../../world-clock";
import { cargo, freight, wheelCentre } from "../../engine/citadel";
import { useBuilt } from "../island/shared";
import { Headlands } from "./headlands";
import { weatheringMap } from "./weathering";
import { architecture } from "./architecture";
import { harbour, vessel } from "./harbour";
import { trackKeepScenery } from "./scenery";
import { Workshop, brass, timber, oak, tau } from "./workshop";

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

function Waterwheel({ player }: { player: THREE.Vector3 }) {
  const sound = useRef<ReturnType<typeof millrace>>(null);
  const nextCheck = useRef(0);
  useEffect(
    () => () => {
      sound.current?.dispose();
      sound.current = null;
    },
    [],
  );
  const wheel = useBuilt(() => {
    const b = new Workshop();
    for (let i = 0; i < 18; i++) {
      const a = (i * tau) / 18;
      const dx = Math.cos(a) * 3.8,
        dy = Math.sin(a) * 3.8;
      b.box(dx, dy, 0, 0.78, 1.5, 1.75, oak, 0, a);
      if (i % 2 === 0) b.beam([0, 0, 0], [dx, dy, 0], 0.32, timber);
      for (const s of [-1, 1]) b.box(dx * 0.88, dy * 0.88, s * 0.85, 0.18, 1.24, 0.14, brass, 0, a);
    }
    b.box(0, 0, 0, 1, 1, 4, brass);
    return b.build();
  });
  useFrame(({ clock }) => {
    wheel.group.rotation.z = (-(worldNow() % 18000) / 18000) * tau;
    if (clock.elapsedTime < nextCheck.current) return;
    nextCheck.current = clock.elapsedTime + 0.15;
    sound.current ??= millrace();
    sound.current?.update(player.x, player.y, player.z);
  });
  return <primitive object={wheel.group} position={wheelCentre} />;
}

export default function Citadel({ player }: { player: THREE.Vector3 }) {
  const patina = useBuilt(weatheringMap);
  const built = useBuilt(() => {
    const b = new Workshop();
    architecture(b);
    harbour(b);
    vessel(b);
    return b.build(patina);
  });
  const foreground = useForeground(built);
  useLayoutEffect(() => trackKeepScenery(player, built.group), [player, built]);
  return (
    <group ref={foreground} name="Windanchor Keep">
      <Headlands texture={patina} />
      <primitive object={built.group} />
      <mesh position-y={-0.38} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[320, 320]} />
        <meshStandardMaterial color="#3f5854" roughness={0.39} />
      </mesh>
      <Waterwheel player={player} />
      <Freight />
    </group>
  );
}
