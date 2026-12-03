"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { ChevronLeft, ChevronRight, Scan } from "lucide-react";
import { useTranslations } from "next-intl";
import type * as THREE from "three";
import type { Appearance, KordiMotion } from "@/entities/character";
import { KordiModel } from "@/entities/character/three";
import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import styles from "./wardrobe.module.css";

const IDLE: KordiMotion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };

function Turntable({ appearance, spin, reduced }: { appearance: Appearance; spin: React.RefObject<number>; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<KordiMotion>({ ...IDLE });
  useFrame(({ clock }, dt) => {
    if (!group.current) return;
    group.current.rotation.y = spin.current + (reduced ? 0 : Math.sin(clock.elapsedTime * 0.38) * 0.12);
    motion.current.phase += dt * 1.5;
    motion.current.amount = reduced ? 0 : 0.08;
  });
  return <group ref={group}><KordiModel motion={motion} appearance={appearance} /></group>;
}

export function CharacterPreview({ appearance }: { appearance: Appearance }) {
  const t = useTranslations("character");
  const spin = useRef(0.13);
  const drag = useRef<number | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  function rotate(amount: number) {
    spin.current += amount;
    redraw.current?.();
  }
  return (
    <section className={styles.preview} aria-label={t("preview")}>
      <div className={styles.stageHeading}><Scan aria-hidden /><h2>{t("preview")}</h2></div>
      <div className={styles.scene}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (drag.current !== null) {
            rotate((e.clientX - drag.current) * 0.012);
            drag.current = e.clientX;
          }
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        <Canvas shadows dpr={[1, 1.75]} frameloop={reduced ? "demand" : "always"} camera={{ position: [0, 1.70, 4.0], fov: 37 }}
          onCreated={({ camera, invalidate }) => { camera.lookAt(0, 0.91, 0); redraw.current = invalidate; }}>
          <hemisphereLight args={["#fffaf1", "#c8b5cf", 1.78]} />
          <directionalLight position={[-2.2, 3.6, 3.1]} intensity={2.45} color="#fff4df" castShadow shadow-normalBias={0.012}
            shadow-camera-left={-1.5} shadow-camera-right={1.5} shadow-camera-top={2.5} shadow-camera-bottom={-1.4} />
          <directionalLight position={[2, 2.3, -2]} intensity={2} color="#c7d7ff" />
          <Turntable appearance={appearance} spin={spin} reduced={reduced} />
          <mesh position={[0, -0.11, 0]} receiveShadow>
            <cylinderGeometry args={[0.94, 0.89, 0.16, 64]} /><meshStandardMaterial color="#49435f" roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.056, 0]} receiveShadow>
            <cylinderGeometry args={[0.93, 0.94, 0.03, 64]} /><meshStandardMaterial color="#e7ba83" metalness={0.36} roughness={0.46} />
          </mesh>
          <mesh position={[0, -0.026, 0]} receiveShadow>
            <cylinderGeometry args={[0.91, 0.93, 0.05, 64]} /><meshStandardMaterial color="#b49bb2" roughness={0.95} />
          </mesh>
        </Canvas>
      </div>
      <div className={styles.rotation}>
        <button type="button" aria-label={t("turnLeft")} onClick={() => rotate(-Math.PI / 6)}><ChevronLeft aria-hidden /></button>
        <span>{t("dragHint")}</span>
        <button type="button" aria-label={t("turnRight")} onClick={() => rotate(Math.PI / 6)}><ChevronRight aria-hidden /></button>
      </div>
    </section>
  );
}
