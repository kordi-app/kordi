"use client";

import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useBuilt } from "./island/shared";
import { catBody, catEar, catFace, catTail, sampleCatPaw } from "./piano-cat-shape";

export type CatPose = { phase: number; walking: number; sitting: boolean; petting: boolean };
const FUR = "#bd875a";
const SOCKS = "#e8d6b9";
const CHEEKS = "#eee0c7";
const CHARCOAL = "#30231e";
const UP = new THREE.Vector3(0, 1, 0);
const shoulder = new THREE.Vector3(), knee = new THREE.Vector3(), pad = new THREE.Vector3(), direction = new THREE.Vector3();
const gait = new THREE.Vector2();
const PAWS = [
  [-0.143, 0.285, 0, "Left forepaw"],
  [0.143, 0.285, 0.5, "Right forepaw"],
  [-0.175, -0.30, 0.73, "Left hind paw"],
  [0.175, -0.30, 0.23, "Right hind paw"],
] as const;

function limb(mesh: THREE.Mesh | null, from: THREE.Vector3, to: THREE.Vector3, radius: number, depth: number) {
  if (!mesh) return;
  direction.subVectors(to, from);
  const distance = direction.length();
  mesh.position.copy(from).addScaledVector(direction, 0.5);
  mesh.scale.set(radius, distance * 0.5 + 0.032, depth);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(Math.max(distance, 0.001)));
}

function whiskers() {
  const paths: THREE.Curve<THREE.Vector3>[] = [];
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      paths.push(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(side * 0.102, -0.083 + i * 0.019, 0.223),
        new THREE.Vector3(side * 0.205, -0.072 + i * 0.042, 0.245),
        new THREE.Vector3(side * (0.299 - Math.abs(i) * 0.018), -0.094 + i * 0.064, 0.221),
      ));
    }
  }
  return paths;
}

export function PianoCatModel({ pose }: { pose: RefObject<CatPose> }) {
  const body = useBuilt(catBody);
  const face = useBuilt(catFace);
  const ear = useBuilt(catEar);
  const tailMesh = useBuilt(catTail);
  const round = useBuilt(() => new THREE.SphereGeometry(1, 24, 16));
  const whiskerShapes = useBuilt(() => {
    const parts = whiskers().map((path) => new THREE.TubeGeometry(path, 8, 0.0028, 5, false));
    return { parts, dispose: () => parts.forEach((g) => g.dispose()) };
  });
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const eyes = useRef<(THREE.Group | null)[]>([]);
  const ears = useRef<(THREE.Group | null)[]>([]);
  const upper = useRef<(THREE.Mesh | null)[]>([]);
  const lower = useRef<(THREE.Mesh | null)[]>([]);
  const paws = useRef<(THREE.Mesh | null)[]>([]);
  const settle = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    const t = clock.elapsedTime, dt = Math.min(rawDelta, 0.05);
    const s = pose.current;
    settle.current = THREE.MathUtils.damp(settle.current, Number(s.sitting), 8, dt);
    const sit = settle.current, breath = Math.sin(t * 2.4) * 0.007 * (1 - s.walking);
    const bob = Math.cos(s.phase * Math.PI * 4) * 0.015 * s.walking;
    if (torso.current) {
      torso.current.position.y = breath + bob - sit * 0.039;
      torso.current.rotation.x = -0.24 * sit + Math.sin(s.phase * Math.PI * 4) * 0.032 * s.walking;
      torso.current.scale.set(1 + 0.5 * breath, 1 + breath, 1);
    }
    if (head.current) {
      head.current.position.y = 0.634 + 0.072 * sit + breath + bob * 0.42;
      head.current.rotation.x = s.petting ? -0.19 : -sit * 0.40 + Math.cos(s.phase * Math.PI * 2) * 0.043 * s.walking;
      head.current.rotation.z = s.petting ? Math.sin(t * 2.6) * 0.085 : Math.sin(t * 0.8) * 0.036 * (1 - s.walking);
      head.current.rotation.y = Math.sin(t * 0.96) * (s.petting ? 0.09 : 0.045);
    }
    if (tail.current) {
      tail.current.position.y = 0.41 + bob - sit * 0.11;
      tail.current.rotation.y = Math.sin(t * (s.petting ? 4.5 : 2.4)) * (s.petting ? 0.32 : 0.22) + sit * 0.34;
      tail.current.rotation.x = 0.20 * sit + Math.sin(t * 2.2 - 0.5) * 0.08;
      tail.current.rotation.z = Math.sin(t * 2.4 + 0.4) * 0.12;
    }

    const blink = Math.max(0.14, 1 - Math.max(0, 1 - Math.abs(t % 4.7 - 4.35) / 0.135) * 0.93);
    for (const [i, sign] of [-1, 1].entries()) {
      const eye = eyes.current[i], earGroup = ears.current[i];
      if (eye) eye.scale.y = blink * (s.petting ? 0.83 : 1);
      if (earGroup) earGroup.rotation.z = -sign * (0.19 + Math.sin(t * 2.4 + i * 0.7) ** 8 * 0.08);
    }

    PAWS.forEach(([x, z, phase], i) => {
      const front = i < 2;
      sampleCatPaw(s.phase, phase, gait);
      shoulder.set(x - Math.sign(x) * (front ? 0.009 : 0.018), (front ? 0.405 : 0.375) + bob + (front ? 0.035 : -0.12) * sit, z);
      pad.set(x + Math.sign(x) * 0.014, 0.047 + gait.y * s.walking, z + gait.x * s.walking + (!front ? 0.19 * sit : 0.04));
      knee.copy(shoulder).lerp(pad, front ? 0.48 : 0.51);
      knee.z += front ? -0.024 : 0.092 + 0.047 * sit;
      limb(upper.current[i], shoulder, knee, front ? 0.076 : 0.122, front ? 0.082 : 0.135);
      limb(lower.current[i], knee, pad, front ? 0.057 : 0.061, front ? 0.060 : 0.066);
      if (paws.current[i]) paws.current[i]!.position.copy(pad);
    });
  });

  return <group name="Piano cat">
    <group ref={torso} name="Rounded torso">
      <mesh geometry={body} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.84} />
      </mesh>
    </group>
    {PAWS.map(([x, z, , label], i) => <group key={label} name={label}>
      <mesh ref={(mesh) => { upper.current[i] = mesh; }} geometry={round} position={[x, 0.31, z]} scale={[0.09, 0.13, 0.09]} castShadow>
        <meshStandardMaterial color={FUR} roughness={0.83} />
      </mesh>
      <mesh ref={(mesh) => { lower.current[i] = mesh; }} geometry={round} position={[x, 0.14, z]} scale={[0.053, 0.115, 0.06]} castShadow>
        <meshStandardMaterial color={FUR} roughness={0.88} />
      </mesh>
      <mesh ref={(mesh) => { paws.current[i] = mesh; }} geometry={round} position={[x, 0.047, z]} scale={[0.069, 0.048, 0.097]} castShadow>
        <meshStandardMaterial color={SOCKS} roughness={0.91} />
      </mesh>
    </group>)}
    <group ref={head} name="Head" position={[0, 0.634, 0.431]}>
      <mesh geometry={face} scale={[0.267, 0.223, 0.239]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.82} />
      </mesh>
      {[-1, 1].map((side, index) => <group key={side} ref={(node) => { ears.current[index] = node; }}
        name={side < 0 ? "Left ear" : "Right ear"} position={[side * 0.151, 0.145, 0.007]} rotation={[0.14, side * 0.22, -side * 0.19]}
        scale={[1.06, 0.78, 1.18]}>
        <mesh geometry={ear} castShadow>
          <meshStandardMaterial color="#ae754d" roughness={0.86} />
        </mesh>
        <mesh geometry={ear} position={[0, 0.015, 0.033]} scale={[0.70, 0.72, 0.25]}>
          <meshStandardMaterial color="#c8917d" roughness={0.93} />
        </mesh>
      </group>)}
      {[-1, 1].map((side, index) => <group key={side} ref={(node) => { eyes.current[index] = node; }}
        name={side < 0 ? "Left eye" : "Right eye"} position={[side * 0.106, 0.034, 0.201]} rotation={[-0.10, side * 0.43, side * 0.15]}>
        <mesh geometry={round} scale={[0.059, 0.045, 0.026]}>
          <meshStandardMaterial color="#674631" roughness={0.68} />
        </mesh>
        <mesh geometry={round} position={[0, 0.001, 0.016]} scale={[0.045, 0.039, 0.019]}>
          <meshStandardMaterial color="#a4863d" roughness={0.47} />
        </mesh>
        <mesh geometry={round} position={[0, -0.001, 0.030]} scale={[0.018, 0.035, 0.009]}>
          <meshStandardMaterial color="#211b16" roughness={0.4} />
        </mesh>
        <mesh geometry={round} position={[-0.012, 0.014, 0.036]} scale={[0.009, 0.008, 0.004]}>
          <meshBasicMaterial color="#ffeccd" />
        </mesh>
      </group>)}
      <group name="Muzzle">
        <mesh geometry={round} position={[0, -0.137, 0.165]} scale={[0.091, 0.051, 0.084]} castShadow>
          <meshStandardMaterial color="#e2c5a1" roughness={0.9} />
        </mesh>
        {[-1, 1].map((side) => <mesh key={side} geometry={round} position={[side * 0.051, -0.078, 0.201]} scale={[0.081, 0.054, 0.072]} castShadow>
          <meshStandardMaterial color={CHEEKS} roughness={0.84} />
        </mesh>)}
        <mesh geometry={round} position={[0, -0.049, 0.262]} scale={[0.040, 0.023, 0.021]}>
          <meshStandardMaterial color="#ba7d7a" roughness={0.55} />
        </mesh>
        <mesh geometry={round} position={[0, -0.092, 0.272]} scale={[0.009, 0.027, 0.005]}>
          <meshStandardMaterial color={CHARCOAL} roughness={0.9} />
        </mesh>
        {whiskerShapes.parts.map((geometry, i) => <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color="#dbcbb3" roughness={0.89} />
        </mesh>)}
      </group>
    </group>
    <group ref={tail} name="Curved tail" position={[0, 0.41, -0.40]}>
      <mesh geometry={tailMesh} castShadow>
        <meshStandardMaterial vertexColors roughness={0.86} />
      </mesh>
    </group>
  </group>;
}
