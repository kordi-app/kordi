"use client";

import * as THREE from "three";
import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { cargo, climbs, flights, freight, KEEP, keepState, seals, ways, type Way } from "../../engine/citadel";
import { useBuilt } from "../island/shared";
import { clearFallsView } from "../island/falls-visibility";
import { Headlands } from "./headlands";
import { weatheringMap } from "./weathering";
import { architecture } from "./architecture";
import { harbour, vessel } from "./harbour";
import { Workshop, brass, ivory, deep, iron, charcoal, oak, timber } from "./workshop";

function mechanism(b: Workshop, way: Way) {
  if (way === "gate") {
    for (let i = -5; i <= 5; i++) b.box(i * 0.53, 15, 34, 0.19, 6, 0.29, iron);
    for (const y of [12.35, 14.8, 17.55]) b.box(0, y, 34, 6, 0.23, 0.34, brass);
  } else if (way === "bridge" || way === "plank") {
    const left = way === "bridge" ? -33 : 23;
    const length = way === "bridge" ? 66 : 7;
    const y = way === "bridge" ? 22 : 32;
    const z = way === "bridge" ? 10 : -15;
    for (let i = 0; i < length * 2; i++)
      b.box(left + (i + 0.5) / 2, y - 0.17, z, 0.48, 0.34, 4, i % 3 ? oak : timber);
    for (const s of [-1, 1]) {
      b.box(left + length / 2, y - 0.48, z + s * 1.78, length, 0.46, 0.26, iron);
      b.box(left + length / 2, y + 0.02, z + s * 1.9, length, 0.06, 0.15, brass);
    }
  } else if (way === "postern") {
    for (const t of flights.find((f) => f.treads[0].way === way)!.treads) {
      b.box(t.x, t.top - 0.23, t.z, t.w, 0.46, t.d, oak);
      for (const s of [-1, 1]) b.box(t.x + s * 2, t.top + 0.27, t.z, 0.14, 1.14, 0.25, brass);
    }
  } else if (way === "lift") {
    for (const side of [-1, 1]) b.post(freight.x + side * 1.8, 32, freight.z, 0.071, 40, iron);
  } else {
    const ladder = climbs.find((c) => c.way === way)!;
    const { x, y, z } = ladder.bottom;
    const h = ladder.top - y;
    for (const s of [-1, 1]) b.box(x + s * 0.62, y + h / 2, z - 0.76, 0.13, h + 2, 0.18, brass);
    for (let i = 0; i < h * 2; i++) b.box(x, y + i * 0.5, z - 0.76, 1.24, 0.14, 0.15, oak);
  }
}

function MovingWay({ way, player }: { way: Way; player: THREE.Vector3 }) {
  const object = useBuilt(() => {
    const b = new Workshop();
    mechanism(b, way);
    return b.build(player);
  });
  const moving = useRef<THREE.Group>(null);
  const mark = useRef<THREE.MeshBasicMaterial>(null);
  const plate = useRef<THREE.Group>(null);
  const p = KEEP.switches[way];
  useFrame(() => {
    const f = keepState.progress[way];
    const g = moving.current;
    if (!g) return;
    g.visible = way === "gate" ? f < 1 : f > 0;
    if (way === "gate") g.position.y = 6 * f;
    else if (way === "bridge" || way === "plank") {
      g.scale.x = Math.max(0.001, f);
      g.position.x = (way === "bridge" ? -33 : 23) * (1 - f);
    } else if (way === "postern") g.position.y = -3 * (1 - f);
    if (plate.current) plate.current.position.y = p.y + 0.145 - 0.113 * f;
    if (mark.current) mark.current.color.set(f > 0.5 ? "#a6cab1" : "#ffbd51");
  });
  return (
    <>
      <primitive ref={moving} object={object.group} />
      <group ref={plate} position={[p.x, p.y, p.z]}>
        <mesh>
          <cylinderGeometry args={[1.1, 1.18, 0.18, 12]} />
          <meshStandardMaterial color={charcoal} />
        </mesh>
        <mesh position-y={0.1} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.83, 1.04, 32]} />
          <meshBasicMaterial ref={mark} color={brass} />
        </mesh>
        <mesh position-y={0.11} rotation-y={Math.PI / 4}>
          <boxGeometry args={[0.84, 0.045, 0.84]} />
          <meshStandardMaterial color={brass} />
        </mesh>
      </group>
    </>
  );
}

function Freight({ player }: { player: THREE.Vector3 }) {
  const deck = useRef<THREE.Group>(null);
  const call = useRef<THREE.MeshBasicMaterial>(null);
  const upstairs = useRef<THREE.MeshBasicMaterial>(null);
  const caller = useRef<THREE.Group>(null);
  const wood = useBuilt(() => clearFallsView(new THREE.MeshStandardMaterial({ color: timber }), player));
  useFrame(() => {
    if (deck.current) deck.current.position.y = cargo.fallsLift.y;
    if (caller.current) {
      caller.current.visible = keepState.open.has("lift");
      caller.current.position.y = freight.high + 0.17 - 0.115 * cargo.liftPads.upper;
    }
    if (upstairs.current) upstairs.current.color.set(cargo.liftPads.upper > 0.45 ? "#a6cab1" : brass);
    if (call.current)
      call.current.color.set(cargo.liftPads.lower > 0.45 ? "#a6cab1" : keepState.open.has("lift") ? brass : deep);
  });
  return (
    <group position={[freight.x, 0, freight.z]}>
      <mesh position-y={12.045} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.87, 1.38, 32]} />
        <meshBasicMaterial ref={call} color={deep} />
      </mesh>
      <group ref={caller} position-z={freight.upperPadZ - freight.z}>
        <mesh position-y={-0.08}>
          <cylinderGeometry args={[0.85, 0.92, 0.16, 16]} />
          <meshStandardMaterial color={charcoal} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.016}>
          <ringGeometry args={[0.52, 0.77, 24]} />
          <meshBasicMaterial ref={upstairs} color={brass} />
        </mesh>
      </group>
      <group ref={deck}>
        <mesh position-y={-0.16} material={wood}>
          <cylinderGeometry args={[freight.radius, freight.radius, 0.32, 16]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.015}>
          <ringGeometry args={[1.31, 1.57, 32]} />
          <meshBasicMaterial color={ivory} />
        </mesh>
        <mesh rotation-y={Math.PI / 4} position-y={0.01}>
          <boxGeometry args={[1, 0.04, 1]} />
          <meshStandardMaterial color={brass} />
        </mesh>
      </group>
    </group>
  );
}

function Seals() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const pose = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    let n = 0;
    seals.forEach(({ x, y, z }, i) => {
      if (keepState.found.has(i)) return;
      pose.position.set(x, y + 1 + 0.13 * Math.sin(clock.elapsedTime * 2 + i), z);
      pose.rotation.y = clock.elapsedTime + i;
      pose.updateMatrix();
      mesh.current!.setMatrixAt(n++, pose.matrix);
    });
    mesh.current.count = n;
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh args={[undefined, undefined, seals.length]} ref={mesh} frustumCulled={false}>
      <octahedronGeometry args={[0.46]} />
      <meshStandardMaterial color="#ffcf58" emissive="#ff9a16" emissiveIntensity={0.75} flatShading />
    </instancedMesh>
  );
}

export default function Citadel({ player }: { player: THREE.Vector3 }) {
  const patina = useBuilt(weatheringMap);
  const built = useBuilt(() => {
    const b = new Workshop();
    architecture(b);
    harbour(b);
    vessel(b);
    return b.build(player, patina);
  });
  return (
    <group name="Windanchor Keep">
      <Headlands texture={patina} />
      <primitive object={built.group} />
      <mesh position-y={-0.38} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[320, 320]} />
        <meshStandardMaterial color="#3f5854" roughness={0.39} />
      </mesh>
      {ways.map((way) => (
        <MovingWay key={way} way={way} player={player} />
      ))}
      <Freight player={player} />
      <Seals />
    </group>
  );
}
