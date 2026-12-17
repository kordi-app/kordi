"use client";

import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { aquariumSwimPath, sampleAquariumSwim, type SwimPose } from "../../engine/aquarium-swim";
import { HALL_AQUARIUM } from "../../engine/hall-aquarium";
import { lerpAngle } from "../../engine/physics";
import { COLLECTION_BY_SITE, type Fish, type FishingSite } from "../../lib/fishing-catalog";
import { SHADOW_PROFILES } from "../../fishing-water";
import { debugSeam } from "../../lib/debug-seam";
import { useBuilt } from "../island/shared";
import { HABITATS, aquariumBeds, aquariumCabinet, aquariumGlass } from "./aquarium-geometry";
import { buildFishModel } from "./models/specimen";

const { x, z } = HALL_AQUARIUM;
const BRASS = "#9a7751";
const FISH_SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66 });

function Cabinet() {
  const cabinet = useBuilt(aquariumCabinet);
  const beds = useBuilt(aquariumBeds);
  const glass = useBuilt(aquariumGlass);
  return <>
    <mesh geometry={cabinet} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.47} metalness={.17} />
    </mesh>
    <mesh geometry={beds}>
      <meshStandardMaterial vertexColors roughness={.79} side={THREE.DoubleSide} />
    </mesh>
    <mesh geometry={glass} renderOrder={3}>
      <meshStandardMaterial vertexColors transparent opacity={.29} depthWrite={false}
        side={THREE.DoubleSide} forceSinglePass roughness={.28} />
    </mesh>
  </>;
}

type SwimRegistration = (mesh: THREE.Mesh, path: ReturnType<typeof aquariumSwimPath>) => () => void;

function ExhibitFish({ fish, replica = false, displayX = 0, join }: {
  fish: Fish; replica?: boolean; displayX?: number; join?: SwimRegistration;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const model = buildFishModel(fish);
    model.computeBoundingBox();
    const size = model.boundingBox!.getSize(new THREE.Vector3());
    const length = replica ? .24 : .60 * SHADOW_PROFILES[fish][1];
    const scale = Math.min(
      length / Math.max(.01, size.x, size.y, size.z),
      1.10 / Math.max(.01, size.y),
      1.46 / Math.max(.01, Math.hypot(size.x, size.z)),
    );
    return model.scale(scale, scale, scale);
  }, [fish, replica]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    if (!join || !mesh.current || !geometry.boundingBox) return;
    return join(mesh.current, aquariumSwimPath(fish, geometry.boundingBox.getSize(new THREE.Vector3())));
  }, [fish, geometry, join]);
  return replica ? (
    <group position={[displayX, .47, .99]} name={`replica-${fish}`}>
      <mesh position={[0, -.033, 0]}>
        <cylinderGeometry args={[.101, .118, .058, 12]} />
        <meshStandardMaterial color={BRASS} metalness={.44} roughness={.38} />
      </mesh>
      <mesh ref={mesh} geometry={geometry} material={FISH_SKIN} position={[0, .09, 0]} rotation={[.08, -.25, .12]} />
    </group>
  ) : <mesh ref={mesh} name={`donated-${fish}`} geometry={geometry} material={FISH_SKIN} position={[0, 1.15, 0]} />;
}

function Habitat({ theme, donated, join }: { theme: typeof HABITATS[number]; donated: readonly Fish[]; join: SwimRegistration }) {
  const species = COLLECTION_BY_SITE[theme.site] as readonly Fish[];
  return <group position={[theme.x, 0, 0]} name={`aquarium-${theme.site}`}>
    {donated.filter(fish => species.includes(fish)).map(fish => <ExhibitFish key={fish} fish={fish} join={join} />)}
  </group>;
}

// Keep the label laid out when the camera passes it. Switching display
// on the first turn can stall the frame even though the sign is offscreen.
function AquariumSign() {
  const t = useTranslations("neonFishing");
  const [hidden, setHidden] = useState(false);
  return (
    <Html position={[0, 3.02, 0]} center distanceFactor={11} zIndexRange={[20, 0]}
      onOcclude={setHidden} style={{ pointerEvents: "none", visibility: hidden ? "hidden" : "visible" }}>
      <span className="block rounded border border-[#c3a674] bg-[#233d40]/92 px-3 py-1 text-sm font-semibold whitespace-nowrap text-[#ffedc9]">
        {t("aquarium")}
      </span>
    </Html>
  );
}

/** Donated specimens live here; crafted models go on the brass shelf rather than back in the tank. */
export function HallAquarium({ donated, models }: { donated: readonly Fish[]; models: readonly Fish[] }) {
  const root = useRef<THREE.Group>(null);
  const fish = useRef(new Map<THREE.Mesh, ReturnType<typeof aquariumSwimPath>>());
  const swim = useRef<SwimPose>({ x: 0, y: 0, z: 0, yaw: null, pitch: 0, roll: 0 });
  const join = useCallback<SwimRegistration>((mesh, path) => {
    const tank = fish.current;
    tank.set(mesh, path);
    return () => { tank.delete(mesh); };
  }, []);
  useFrame(({ clock }, delta) => {
    if (!root.current?.parent?.visible || !Number.isFinite(delta) || delta < 0) return;
    const pose = swim.current;
    const ease = 1 - Math.exp(-4.5 * delta);
    for (const [mesh, path] of fish.current) {
      sampleAquariumSwim(path, clock.elapsedTime, pose);
      mesh.position.set(pose.x, pose.y, pose.z);
      const yaw = pose.yaw == null ? mesh.rotation.y : lerpAngle(mesh.rotation.y, pose.yaw, ease);
      mesh.rotation.set(pose.pitch, yaw, pose.roll);
    }
  });
  useEffect(() => {
    const debug = debugSeam;
    if (!debug) return;
    debug.aquarium = (site?: FishingSite) => {
      const tank = site ? root.current?.getObjectByName(`aquarium-${site}`) : root.current;
      const items: string[] = [];
      tank?.traverse(node => { if (/^(donated|replica)-/.test(node.name)) items.push(node.name); });
      return items;
    };
    return () => { delete debug.aquarium; };
  }, []);
  return <group ref={root} position={[x, 0, z]} name="hall-aquarium">
    <Cabinet />
    {HABITATS.map(theme => <Habitat key={theme.site} theme={theme} donated={donated} join={join} />)}
    {models.map((fish, i) => <ExhibitFish key={fish} fish={fish} replica
      displayX={(i - (models.length - 1) / 2) * Math.min(.55, 6.25 / Math.max(1, models.length - 1))} />)}
    <AquariumSign />
  </group>;
}
