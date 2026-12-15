"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CHIMES, fallsLift, FLIGHTS, LIFT, SUMMIT } from "../../engine/falls-trail";
import { Summit } from "./summit";
import { useWorldMotion } from "../hooks/use-world-motion";
import { sinceHit, useBuilt } from "./shared";
import { liftRing, liftSparkles, springBridge, trailFlight, trailLandings } from "./trail-mesh";

const KEY_COLORS = ["#76aea3", "#85beb5", "#88c6cc", "#ded4ac", "#f7d493", "#ded4ac", "#88c6cc", "#76aea3"].map(
  (c) => new THREE.Color(c),
);
const LIGHT = new THREE.Color("#fff5bc");

function ChimeKeys() {
  const keys = useRef<THREE.InstancedMesh>(null);
  const flashes = useRef(0);
  const tint = useRef(new THREE.Color());
  useLayoutEffect(() => {
    const mesh = keys.current!;
    const m = new THREE.Matrix4();
    CHIMES.forEach(({ x, z, w, d, top }, i) => {
      mesh.setMatrixAt(i, m.makeScale(w - 0.044, 0.16, d - 0.18).setPosition(x, top - 0.08, z));
      mesh.setColorAt(i, KEY_COLORS[i]);
    });
    mesh.computeBoundingSphere();
  }, []);
  useFrame(({ clock }) => {
    const mesh = keys.current;
    if (!mesh?.instanceColor) return;
    let active = 0;
    for (let i = 0; i < CHIMES.length; i++) {
      const age = sinceHit(CHIMES[i].tag, clock.elapsedTime);
      const live = age >= 0 && age < 1.2;
      if (live) active |= 1 << i;
      if (live || flashes.current & (1 << i))
        mesh.setColorAt(i, tint.current.copy(KEY_COLORS[i]).lerp(LIGHT, live ? Math.exp(-age * 3) : 0));
    }
    if (active || flashes.current) mesh.instanceColor.needsUpdate = true;
    flashes.current = active;
  });
  return (
    <instancedMesh args={[undefined, undefined, CHIMES.length]} ref={keys} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial roughness={0.43} />
    </instancedMesh>
  );
}

function WindLift() {
  const disk = useBuilt(liftRing);
  const sparks = useBuilt(liftSparkles);
  const halo = useBuilt(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  const platform = useRef<THREE.Group>(null);
  const dust = useRef<THREE.Mesh>(null);
  const lower = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null);
  const upper = useRef<THREE.Mesh>(null);
  const reduced = useWorldMotion();
  useFrame(({ clock }) => {
    if (!platform.current || !dust.current || !lower.current || !upper.current) return;
    const t = clock.elapsedTime;
    platform.current.position.y = fallsLift.y;
    platform.current.visible = fallsLift.y > LIFT.low + 0.01;
    dust.current.visible = fallsLift.unlocked;
    dust.current.rotation.y = reduced.matches ? 0 : t * 0.34;
    const charge = fallsLift.hold / LIFT.wait;
    const pulse = reduced.matches ? 0 : Math.max(0, 1 - (t - fallsLift.pulse) / 0.85);
    const glow = lower.current.material;
    glow.color.set(!fallsLift.unlocked ? "#dab573" : charge || fallsLift.direction ? "#fff1a0" : "#91fff1");
    glow.opacity = !fallsLift.unlocked ? 0.32 : reduced.matches || charge ? 1 : 0.84 + 0.15 * Math.sin(t * 3);
    const scale = 1 + (reduced.matches ? 0 : 0.34 * charge + 0.35 * pulse);
    lower.current.scale.setScalar(scale);
    upper.current.scale.setScalar(scale);
  });
  return (
    <group position={[LIFT.x, 0, LIFT.z]}>
      <mesh geometry={disk} position-y={LIFT.low} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.64} />
      </mesh>
      <mesh ref={lower} material={halo} rotation-x={-Math.PI / 2} position-y={LIFT.low + 0.028}>
        <ringGeometry args={[0.96, 1.06, 48]} />
      </mesh>
      <mesh ref={dust} visible={false} geometry={sparks}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <group ref={platform} position-y={SUMMIT}>
        <mesh ref={upper} material={halo} rotation-x={-Math.PI / 2} position-y={0.028}>
          <ringGeometry args={[0.96, 1.06, 48]} />
        </mesh>
        <mesh geometry={disk} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.47} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.145}>
          <torusGeometry args={[LIFT.radius - 0.035, 0.06, 6, 36]} />
          <meshBasicMaterial color="#fff2ac" />
        </mesh>
      </group>
    </group>
  );
}

export function FallsTrail() {
  const parts = useBuilt(() => {
    const geometry = [...FLIGHTS.map((_, i) => trailFlight(i)), trailLandings(), springBridge()];
    return { geometry, dispose: () => geometry.forEach((part) => part.dispose()) };
  });
  const material = useBuilt(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 }));
  return (
    <group name="Harp falls trail">
      {parts.geometry.map((geometry, i) => (
        <mesh key={i} geometry={geometry} material={material} castShadow receiveShadow />
      ))}
      <ChimeKeys />
      <WindLift />
      <Summit />
    </group>
  );
}
