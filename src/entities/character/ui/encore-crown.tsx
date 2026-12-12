"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useWardrobeSculpt } from "./blender-wardrobe";
import type { KordiMotion } from "./kordi-model";

export type EncoreKind = "tide" | "chrono" | "maestro";
export type Motion = { current: KordiMotion };
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .28,
  emissive: "#483056", emissiveIntensity: .3, side: THREE.DoubleSide });
const light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
const ring = new THREE.TorusGeometry(1, .018, 5, 56);
const gleam = new THREE.MeshBasicMaterial({ color: "#ffe799", toneMapped: false });

export function EncoreCrown({ kind, motion }: { kind: EncoreKind; motion?: Motion }) {
  const parts = useWardrobeSculpt(kind + "-crown");
  const base = useRef<THREE.Group>(null);
  const orbit = useRef<THREE.Group>(null);
  const wings = useRef<THREE.Group>(null);
  const wave = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null);
  const last = useRef(0);
  const impact = useRef(-10);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (base.current) base.current.position.y = .04 + .028 * Math.sin(t * 2);
    orbit.current?.children.forEach((o, i) => {
      if (kind === "chrono") o.rotation.z = (i ? -1 : 1) * t + i * Math.PI / 12;
      else if (kind === "tide") {
        const a = t * 1.45 + i * Math.PI;
        o.position.set(.43 * Math.cos(a), .15 + .09 * Math.sin(3*a), .39 * Math.sin(a));
        o.scale.y = 1 + .22 * Math.sin(a * 4);
        o.rotation.z = Math.sin(a) * .35;
      } else if (i < 3) {
        o.rotation.set(1.1, .28, t * (i === 1 ? -.8 : .6) + i * 2, "ZXY");
      } else {
        const a = i * Math.PI / 2 + t;
        o.position.set(.5 * Math.cos(a), .16 + .15 * Math.sin(2*a), .5 * Math.sin(a));
      }
    });
    const m = motion?.current;
    if (!m || !wings.current || !wave.current) return;
    wings.current.scale.x = THREE.MathUtils.damp(wings.current.scale.x, m.stretch ? 1.37 : .97, 9, delta);
    if (m.land > .035 && last.current <= .035) impact.current = t;
    last.current = m.land;
    const age = (t - impact.current) * 2;
    wave.current.visible = age < 1;
    wave.current.scale.setScalar(.22 + Math.min(1, age) * .72);
    wave.current.material.opacity = .72 * Math.max(0, 1 - age);
  });
  const geometry = (name: string) => parts?.find(p => p.name === name)?.geometry;
  if (!parts) return <mesh geometry={ring} scale={.27} rotation-x={Math.PI/2} material={gleam} />;
  return <group ref={base}>
    <mesh geometry={geometry("Engraving")} material={paint} />
    {kind === "tide" ? <group ref={orbit}>
      {[0,1].map(i => <mesh key={i} geometry={geometry("Medusa")} material={light} />)}
    </group> : kind === "chrono" ? <>
      <group ref={orbit} position={[0,.06,.31]}>
        {[-1,1].map(s => <mesh key={s} position-x={s*.094} geometry={geometry("Gear")} material={light} rotation-x={Math.PI/2} rotation-order="ZXY" />)}
      </group>
      <group position={[0,-.09,-.36]}>
        <mesh geometry={geometry("Dial")} rotation-x={Math.PI/2} material={light} />
      </group>
    </> : <>
      <group ref={wings} position={[0,-.62,-.28]} scale-x={.97}>
        {[-1,1].map(s => <mesh key={s} scale-x={s} geometry={geometry("Wing")} material={light} />)}
      </group>
      <group ref={orbit} position-y={.12}>
        {[.36,.42,.48].map(r => <mesh key={r} geometry={ring} material={gleam} scale={r} />)}
        {[0,1,2,3].map(i => <mesh key={i} geometry={geometry("Note")} material={light} />)}
      </group>
      <mesh ref={wave} visible={false} position-y={-1.27} geometry={ring} rotation-x={Math.PI/2}>
        <meshBasicMaterial color="#aaffff" transparent depthWrite={false} />
      </mesh>
    </>}
  </group>;
}
