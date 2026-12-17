"use client";

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";
import { CAT_STRIDE } from "../engine/cat-walk";
import { ALLEY_GATE, ALLEY_KEYS, ALLEY_ROOF, ALLEY_STAIRS, ALLEY_X, alleyCatPose, alleyRun } from "../engine/neon-alley";
import { PianoCatAsset } from "./piano-cat-asset";
import type { CatPose } from "./piano-cat-model";
import { useWorldModelUrl } from "./world-model-url";

const CAT_SCALE = 1.08;
const PAPER = "#ffc081";
const FRAME = "#4d4767";
const BRICK = "#3d304a";
const GATE_LIFT = ALLEY_GATE.h + 0.04;

function Box({ at, size, color, light = false }: {
  at: [number, number, number]; size: [number, number, number]; color: string; light?: boolean;
}) {
  return <mesh position={at} receiveShadow={!light}>
    <boxGeometry args={size} />
    {light ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} roughness={0.78} />}
  </mesh>;
}

function RooftopFurniture() {
  const url = useWorldModelUrl("neon-rooftop.glb");
  const { scene } = useLoader(GLTFLoader, url);
  const model = useMemo(() => {
    const clone = scene.clone();
    clone.traverse(o => {
      if (o instanceof THREE.Mesh) markModel(o.geometry, "models/neon-rooftop.glb");
    });
    return clone;
  }, [scene]);
  return <primitive object={model} dispose={null} />;
}

class FurnitureBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Box at={[0, 0.4, 0]} size={[1.7, 0.17, 0.53]} color="#a26a4d" /> : this.props.children; }
}

export function NeonAlley({ previewOpen }: { previewOpen?: boolean }) {
  const record = useRef<THREE.Group>(null);
  const roller = useRef<THREE.Group>(null);
  const cat = useRef<THREE.Group>(null);
  const catPose = useRef<CatPose>({ phase: 0, walking: 0, sitting: false, petting: false });
  const pads = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const stairLights = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const recordSpeed = useRef(0);
  const motionReduced = useRef(false);
  const roofLight = useRef<THREE.PointLight>(null);
  const cup = useRef<THREE.Group>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { motionReduced.current = query.matches; };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useFrame(({ clock }, dt) => {
    const now = clock.elapsedTime;
    const inspect = previewOpen !== undefined;
    const active = previewOpen ?? (alleyRun.openedAt !== null);
    const age = active && !inspect ? Math.max(0, now - alleyRun.lastStrike) : Infinity;
    const power = active ? 0.36 + Math.exp(-age * 1.4) : 0;
    const shutter = inspect ? Number(previewOpen) : alleyRun.shutter;
    const reachedRoof = previewOpen ?? alleyRun.reachedRoof;
    const reduced = motionReduced.current;
    if (record.current) {
      recordSpeed.current = THREE.MathUtils.damp(recordSpeed.current, power * 3.5, 4, dt);
      record.current.rotation.z -= reduced ? 0 : recordSpeed.current * Math.min(dt, 0.05);
    }
    if (roller.current) {
      const open = reduced ? Number(shutter === 1) : THREE.MathUtils.smoothstep(shutter, 0, 1);
      roller.current.position.y = GATE_LIFT * open;
      roller.current.scale.y = Math.max(0.01, 1 - open);
      roller.current.visible = open < 0.999;
    }
    if (cat.current) {
      cat.current.visible = active;
      if (inspect) {
        cat.current.position.set(ALLEY_ROOF.x - 1.15, ALLEY_ROOF.top + 0.03, ALLEY_ROOF.z - 0.4);
        cat.current.rotation.y = Math.PI * 0.1;
        catPose.current.walking = 0;
        catPose.current.sitting = active;
      } else {
        const sample = alleyCatPose();
        cat.current.position.set(sample.x, sample.y + Math.abs(sample.pitch) * 0.14, sample.z);
        cat.current.rotation.order = "YXZ";
        cat.current.rotation.x = sample.pitch;
        const yaw = sample.yaw - cat.current.rotation.y;
        cat.current.rotation.y += reduced || !active ? yaw : Math.atan2(Math.sin(yaw), Math.cos(yaw)) * (1 - Math.exp(-9 * dt));
        catPose.current.walking = Number(alleyRun.catMoving);
        catPose.current.sitting = alleyRun.catLeg === 3;
        catPose.current.phase = (alleyRun.catDistance / (CAT_STRIDE * CAT_SCALE)) % 1;
      }
    }
    pads.current.forEach((pad, i) => {
      if (!pad) return;
      const since = inspect ? (active && i === 3 ? 0.65 : Infinity) : Math.max(0, now - alleyRun.strikes[i]);
      pad.emissiveIntensity = 0.42 + (Number.isFinite(since) ? (reduced ? 0.58 : 1.25 * Math.exp(-since * 3.3)) : 0);
    });
    stairLights.current.forEach((mat, i) => {
      mat?.color.set(shutter === 1 && (inspect || reduced || now - (alleyRun.openedAt ?? now) > 1.1 + i * 0.13) ? PAPER : "#4b465f");
    });
    if (roofLight.current) {
      const intensity = reachedRoof ? 9 : 2;
      roofLight.current.intensity = inspect ? intensity : THREE.MathUtils.damp(roofLight.current.intensity, intensity, 3, dt);
    }
    if (cup.current) cup.current.visible = reachedRoof;
  });

  return <group name="Record shop back alley">
    {ALLEY_KEYS.map((pad, i) => <group key={pad.midi}>
      <Box at={[pad.x, 0.023, pad.z]} size={[pad.w, 0.045, pad.d]} color="#211d35" />
      <mesh position={[pad.x, 0.049, pad.z]} receiveShadow>
        <boxGeometry args={[pad.w - 0.09, 0.025, pad.d - 0.11]} />
        <meshStandardMaterial ref={(mat) => { pads.current[i] = mat; }} color="#eee8ec" emissive={pad.color} emissiveIntensity={0.42} />
      </mesh>
      <Box at={[pad.x, 0.067, pad.z + 0.37]} size={[0.26, 0.013, 0.035]} color={pad.color} light />
    </group>)}
    {ALLEY_KEYS.slice(0, 3).map((pad) => (
      <Box key={pad.midi} at={[pad.x + 0.41, 0.064, pad.z - 0.3]} size={[0.24, 0.082, 0.58]} color="#272035" />
    ))}
    <group position={[12.4, 2.81, -12.095]}>
      <Box at={[0, 0, 0]} size={[1.97, 1.76, 0.19]} color="#211e35" />
      <Box at={[0, -0.85, 0.105]} size={[1.77, 0.035, 0.035]} color={PAPER} light />
      <group ref={record} position={[0, 0.06, 0.137]}>
        <mesh><circleGeometry args={[0.71, 52]} /><meshStandardMaterial color="#2d243c" roughness={0.53} metalness={0.31} /></mesh>
        {[0.26, 0.4, 0.55, 0.663].map((r, i) => <mesh key={r} position={[0, 0, 0.008]}>
          <ringGeometry args={[r, r + (i === 3 ? 0.02 : 0.011), 48]} />
          <meshBasicMaterial color={i === 3 ? "#79e5d5" : "#5b486d"} toneMapped={false} />
        </mesh>)}
        <mesh position={[0, 0, 0.018]}><circleGeometry args={[0.205, 32]} /><meshBasicMaterial color="#ffadbd" /></mesh>
        <Box at={[0.26, 0.063, 0.022]} size={[0.29, 0.04, 0.015]} color={PAPER} light />
        <Box at={[-0.48, 0, 0.022]} size={[0.087, 0.075, 0.015]} color="#77f0d0" light />
      </group>
    </group>
    <group position={[ALLEY_GATE.x, 0, ALLEY_GATE.z]}>
      {[-1, 1].map((side) => <group key={side}>
        <Box at={[side * 1.53, 1.48, 0]} size={[0.24, 2.96, 0.4]} color={FRAME} />
        <Box at={[side * 1.54, 1.23, 0.216]} size={[0.055, 1.96, 0.03]} color="#de9ec6" light />
      </group>)}
      <group name="Record shop shutter" ref={roller}>
        {Array.from({ length: 12 }, (_, i) => <Box key={i} at={[0, 0.105 + i * 0.21, 0]} size={[2.84, 0.214, 0.19]} color={i % 2 === 0 ? "#625772" : "#49415c"} />)}
        <Box at={[0, 0.075, 0.111]} size={[2.79, 0.075, 0.055]} color={PAPER} light />
      </group>
      <Box at={[0, 2.78, 0.12]} size={[3.37, 0.47, 0.5]} color={BRICK} />
      <Box at={[0, 2.55, 0.39]} size={[3.22, 0.13, 0.12]} color={FRAME} />
      <Box at={[0, 2.72, 0.393]} size={[1.54, 0.05, 0.025]} color="#79e5d5" light />
      <Box at={[0, 3.02, 0.17]} size={[3.51, 0.12, 0.60]} color={FRAME} />
    </group>
    {[-1, 1].map((side) => <group key={side}>
      <Box at={[ALLEY_X + side * 1.53, 1.5, -14.87]} size={[0.22, 3, 4.7]} color={BRICK} />
      <Box at={[ALLEY_X + side * 1.53, 3.01, -14.87]} size={[0.27, 0.09, 4.7]} color={FRAME} />
    </group>)}
    {ALLEY_STAIRS.map((step, i) => <group key={step.z}>
      <Box at={[step.x, step.top / 2, step.z]} size={[step.w, step.top, step.d]} color={i % 2 === 0 ? FRAME : "#58516b"} />
      <mesh position={[step.x, step.top - 0.055, step.z + step.d / 2 + 0.015]}>
        <boxGeometry args={[2.14, 0.045, 0.032]} />
        <meshBasicMaterial ref={(mat) => { stairLights.current[i] = mat; }} color="#4b465f" toneMapped={false} />
      </mesh>
    </group>)}
    <group name="Record shop rooftop" position={[ALLEY_ROOF.x, ALLEY_ROOF.top, ALLEY_ROOF.z]}>
      <Box at={[0, -ALLEY_ROOF.top / 2, 0]} size={[ALLEY_ROOF.w, ALLEY_ROOF.top, ALLEY_ROOF.d]} color={BRICK} />
      <Box at={[0, -0.065, 0]} size={[ALLEY_ROOF.w + 0.06, 0.13, ALLEY_ROOF.d + 0.035]} color="#6d5873" />
      <Box at={[0, 0.021, -0.64]} size={[3.77, 0.042, 2.61]} color="#724054" />
      <Box at={[0, 0.028, -0.64]} size={[3.59, 0.038, 2.42]} color="#965669" />
      <Box at={[0, 0.27, -2]} size={[4.51, 0.54, 0.17]} color={FRAME} />
      {[-1, 1].map((side) => <Box key={side} at={[side * 2.18, 0.22, -0.6]} size={[0.17, 0.44, 2.92]} color={FRAME} />)}
      <group name="Rooftop furniture" position={[0, 0.04, -0.91]}>
        <FurnitureBoundary><Suspense fallback={null}><RooftopFurniture /></Suspense></FurnitureBoundary>
      </group>
      <pointLight ref={roofLight} position={[0, 1.5, -0.85]} intensity={2} distance={5} color={PAPER} decay={2} />
      <group ref={cup} visible={false} position={[1.24, 0.57, -0.64]}>
        <mesh><cylinderGeometry args={[0.082, 0.07, 0.15, 18]} /><meshStandardMaterial color="#ffc591" /></mesh>
      </group>
    </group>
    <group ref={cat} visible={false} scale={CAT_SCALE}><PianoCatAsset pose={catPose} /></group>
  </group>;
}
