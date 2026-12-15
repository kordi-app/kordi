"use client";

import { useRef, type RefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { KordiModel } from "@/entities/character/three";
import type { Appearance, KordiMotion, TailorLook } from "@/entities/character";

const IDLE: KordiMotion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };

function Turntable({ appearance, tailoring, spin, reduced }: { appearance: Appearance; tailoring?: TailorLook; spin: RefObject<number>; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<KordiMotion>({ ...IDLE });
  useFrame(({ clock }, dt) => {
    if (!group.current) return;
    group.current.rotation.y = spin.current + (reduced ? 0 : Math.sin(clock.elapsedTime * 0.38) * 0.12);
    motion.current.phase += dt * 1.5;
    motion.current.amount = reduced ? 0 : 0.08;
  });
  return <group ref={group}><KordiModel motion={motion} appearance={appearance} tailoring={tailoring} /></group>;
}

export function CharacterPreviewCanvas({ appearance, tailoring, spin, redrawRef, reduced, inWorld }: {
  inWorld?: boolean;
  appearance: Appearance; tailoring?: TailorLook;
  spin: RefObject<number>;
  redrawRef: RefObject<(() => void) | null>;
  reduced: boolean;
}) {
  return (
    <Canvas shadows dpr={[1, 1.75]} frameloop={reduced ? "demand" : "always"} camera={{ position: [0, 1.70, 4.0], fov: inWorld ? 41 : 37 }}
      onCreated={({ camera, invalidate }) => {
        camera.lookAt(0, 0.91, 0);
        redrawRef.current = invalidate;
        invalidate();
      }}>
      <hemisphereLight args={["#fffaf1", "#c8b5cf", 1.78]} />
      <directionalLight position={[-2.2, 3.6, 3.1]} intensity={2.45} color="#fff4df" castShadow shadow-normalBias={0.012}
        shadow-camera-left={-1.5} shadow-camera-right={1.5} shadow-camera-top={2.5} shadow-camera-bottom={-1.4} />
      <directionalLight position={[2, 2.3, -2]} intensity={2} color="#c7d7ff" />
      <Turntable appearance={appearance} tailoring={tailoring} spin={spin} reduced={reduced} />
      <mesh position={[0, -0.11, 0]} receiveShadow>
        <cylinderGeometry args={[0.94, 0.89, 0.16, 64]} /><meshStandardMaterial color={inWorld ? "#292a2e" : "#49435f"} roughness={0.58} />
      </mesh>
      <mesh position={[0, -0.056, 0]} receiveShadow>
        <cylinderGeometry args={[0.93, 0.94, 0.03, 64]} /><meshStandardMaterial color={inWorld ? "#c6a56b" : "#e7ba83"} metalness={0.36} roughness={0.46} />
      </mesh>
      <mesh position={[0, -0.026, 0]} receiveShadow>
        <cylinderGeometry args={[0.91, 0.93, 0.05, 64]} /><meshStandardMaterial color={inWorld ? "#534f47" : "#b49bb2"} roughness={0.95} />
      </mesh>
    </Canvas>
  );
}
