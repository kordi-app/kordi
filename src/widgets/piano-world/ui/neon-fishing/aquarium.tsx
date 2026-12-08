"use client";

import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HALL_AQUARIUM } from "../../engine/hall-aquarium";
import { FISH_BY_SITE, type Fish, type FishingSite } from "../../lib/fishing-catalog";
import { SHADOW_PROFILES } from "../../fishing-water";
import { debugSeam } from "../../lib/debug-seam";
import { buildFishModel } from "./models/specimen";

const { x, z, width, depth } = HALL_AQUARIUM;
const BRASS = "#9a7751";
const FRAME = "#334745";
const FISH_SKIN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .66 });
const HABITATS = [
  { site: "stream", x: -2.27, gravel: "#9e9475", water: "#7cbba7", stone: "#6e8a80" },
  { site: "front", x: 0, gravel: "#c8ab7e", water: "#75cbc8", stone: "#ad7d69" },
  { site: "north", x: 2.27, gravel: "#8d8f9b", water: "#81b4c9", stone: "#668095" },
] as const;

function Box({ position, size, color, metalness = 0 }: {
  position: [number, number, number]; size: [number, number, number]; color: string; metalness?: number;
}) {
  return <mesh position={position} receiveShadow>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={.63} metalness={metalness} />
  </mesh>;
}

function ExhibitFish({ fish, index, replica = false, displayX = 0 }: {
  fish: Fish; index: number; replica?: boolean; displayX?: number;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => {
    const model = buildFishModel(fish);
    model.computeBoundingBox();
    const size = model.boundingBox!.getSize(new THREE.Vector3());
    const length = replica ? .24 : .60 * SHADOW_PROFILES[fish][1];
    const scale = length / Math.max(.01, size.x, size.y, size.z);
    return model.scale(scale, scale, scale);
  }, [fish, replica]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    const node = mesh.current;
    if (!node || replica) return;
    const time = clock.getElapsedTime();
    const t = time * (.43 + (index % 4) * .047) + index * 2.39996;
    const layer = index % 3;
    const vx = -.72 * Math.sin(t), vz = .52 * Math.cos(t);
    const half = (geometry.boundingBox!.max.y - geometry.boundingBox!.min.y) / 2;
    const y = THREE.MathUtils.clamp(1.05 + layer * .32 + Math.sin(t * 1.47) * .12, .79 + half, 2.02 - half);
    node.position.set(.72 * Math.cos(t), y, .53 * Math.sin(t));
    node.rotation.set(.08 * Math.sin(t * 1.73), Math.atan2(-vz, vx), .075 * Math.cos(t * 1.52));
  });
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

function Habitat({ theme, donated }: { theme: typeof HABITATS[number]; donated: readonly Fish[] }) {
  const species = FISH_BY_SITE[theme.site] as readonly Fish[];
  return <group position={[theme.x, 0, 0]} name={`aquarium-${theme.site}`}>
    <Box position={[0, .66, 0]} size={[2.17, .15, 1.6]} color={theme.gravel} />
    {[-1.073, 1.073].map(dx => (
      <mesh key={dx} position={[dx, 1.45, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={3}>
        <planeGeometry args={[1.68, 1.48]} />
        <meshStandardMaterial color={theme.water} side={THREE.DoubleSide} transparent opacity={.21} depthWrite={false} roughness={.45} />
      </mesh>
    ))}
    {[-.72, -.14, .57].map((dx, i) => (
      <group key={dx} position={[dx, .78, -.34 + i * .13]} rotation={[0, i * .9, 0]}>
        <mesh scale={[.29 - i * .039, .19 + i * .042, .25]}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color={theme.stone} roughness={.97} flatShading />
        </mesh>
        {[0, 1, 2].map(j => (
          <mesh key={j} position={[j * .073 - .03, .14 + j * .06, 0]} rotation={[.12, 0, (j - 1) * .24]} scale={[.053, .25 + j * .078, .032]}>
            <sphereGeometry args={[1, 6, 6]} />
            <meshStandardMaterial color={theme.site === "front" && i === 1 ? "#db927d" : i % 2 ? "#548e65" : "#507a70"} roughness={.9} />
          </mesh>
        ))}
      </group>
    ))}
    <mesh position={[0, 2.09, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[2.13, 1.51]} />
      <meshStandardMaterial color={theme.water} transparent opacity={.24} depthWrite={false} roughness={.32} />
    </mesh>
    {donated.filter(fish => species.includes(fish)).map((fish, index) => <ExhibitFish key={fish} fish={fish} index={index} />)}
  </group>;
}

/** Donated specimens live here; crafted models go on the brass shelf rather than back in the tank. */
export function HallAquarium({ donated, models }: { donated: readonly Fish[]; models: readonly Fish[] }) {
  const t = useTranslations("neonFishing");
  const root = useRef<THREE.Group>(null);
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
    <Box position={[0, .28, 0]} size={[width + .18, .56, depth + .24]} color="#58594a" />
    <Box position={[0, .57, 0]} size={[width, .12, depth + .08]} color={BRASS} metalness={.35} />
    <Box position={[0, 2.27, 0]} size={[width, .16, depth + .03]} color={FRAME} />
    <Box position={[0, 2.36, 0]} size={[width + .08, .042, depth + .09]} color={BRASS} metalness={.38} />
    {[-3.42, -1.135, 1.135, 3.42].flatMap(dx => [-.86, .86].map(dz => (
      <Box key={`${dx}:${dz}`} position={[dx, 1.42, dz]} size={[.10, 1.68, .095]} color={FRAME} />
    )))}
    {[-.855, .855].map((dz, i) => (
      <mesh key={dz} position={[0, 1.42, dz]} renderOrder={i === 0 ? 1 : 4}>
        <planeGeometry args={[6.87, 1.65]} />
        <meshStandardMaterial color={i === 0 ? "#74aaa4" : "#b2e2de"} side={THREE.DoubleSide} transparent opacity={i === 0 ? .3 : .11} roughness={.3} depthWrite={false} />
      </mesh>
    ))}
    {HABITATS.map(theme => <Habitat key={theme.site} theme={theme} donated={donated} />)}
    {models.map((fish, i) => <ExhibitFish key={fish} fish={fish} replica index={i}
      displayX={(i - (models.length - 1) / 2) * Math.min(.55, 6.25 / Math.max(1, models.length - 1))} />)}
    <Html position={[0, 2.79, 0]} center distanceFactor={11} pointerEvents="none" zIndexRange={[20, 0]}>
      <span className="block rounded border border-[#c3a674] bg-[#233d40]/92 px-3 py-1 text-sm font-semibold whitespace-nowrap text-[#ffedc9]">
        {t("aquarium")}
      </span>
    </Html>
  </group>;
}
