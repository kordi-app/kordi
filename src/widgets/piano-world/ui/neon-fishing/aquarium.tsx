"use client";

import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { aquariumSwimPath, sampleAquariumSwim, type SwimPose } from "../../engine/aquarium-swim";
import { HALL_AQUARIUM } from "../../engine/hall-aquarium";
import { lerpAngle } from "../../engine/physics";
import { COLLECTION_BY_SITE, type Fish, type FishingSite } from "../../lib/fishing-catalog";
import { SHADOW_PROFILES } from "../../fishing-water";
import { debugSeam } from "../../lib/debug-seam";
import { mergeParts, paint, useBuilt } from "../island/shared";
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

type XYZ = [number, number, number];
const beam = (position: XYZ, size: XYZ, color: string) =>
  paint(new THREE.BoxGeometry(...size).translate(...position), color);

function Cabinet() {
  const solid = useBuilt(() => mergeParts([
    beam([0, .28, 0], [width + .18, .56, depth + .24], "#58594a"),
    beam([0, 2.27, 0], [width, .16, depth + .03], FRAME),
    ...[-3.42, -1.135, 1.135, 3.42].flatMap(dx => [-.86, .86].map(dz =>
      beam([dx, 1.42, dz], [.10, 1.68, .095], FRAME))),
  ]));
  const trim = useBuilt(() => mergeParts([
    beam([0, .57, 0], [width, .12, depth + .08], BRASS),
    beam([0, 2.36, 0], [width + .08, .042, depth + .09], BRASS),
  ]));
  return <>
    <mesh geometry={solid} receiveShadow><meshStandardMaterial vertexColors roughness={.63} /></mesh>
    <mesh geometry={trim} receiveShadow><meshStandardMaterial vertexColors roughness={.63} metalness={.36} /></mesh>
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
  const bed = useBuilt(() => mergeParts([-.72, -.14, .57].flatMap((dx, i) => {
    const pose = new THREE.Matrix4().makeRotationY(i * .9).setPosition(dx, .78, -.34 + i * .13);
    const rock = new THREE.DodecahedronGeometry(1, 0).scale(.29 - i * .039, .19 + i * .042, .25);
    rock.computeVertexNormals();
    const sprouts = [0, 1, 2].map((j) => paint(new THREE.SphereGeometry(1, 6, 6)
      .scale(.053, .25 + j * .078, .032).rotateZ((j - 1) * .24).rotateX(.12)
      .translate(j * .073 - .03, .14 + j * .06, 0),
    theme.site === "front" && i === 1 ? "#db927d" : i % 2 ? "#548e65" : "#507a70"));
    return [paint(rock, theme.stone), ...sprouts].map(part => part.applyMatrix4(pose));
  })));
  return <group position={[theme.x, 0, 0]} name={`aquarium-${theme.site}`}>
    <mesh position={[0, .66, 0]} receiveShadow>
      <boxGeometry args={[2.17, .15, 1.6]} /><meshStandardMaterial color={theme.gravel} roughness={.63} />
    </mesh>
    {[-1.073, 1.073].map(dx => (
      <mesh key={dx} position={[dx, 1.45, 0]} rotation={[0, Math.PI / 2, 0]} renderOrder={3}>
        <planeGeometry args={[1.68, 1.48]} />
        <meshStandardMaterial color={theme.water} side={THREE.DoubleSide} transparent opacity={.21} depthWrite={false} roughness={.45} />
      </mesh>
    ))}
    <mesh geometry={bed}><meshStandardMaterial vertexColors roughness={.9} /></mesh>
    <mesh position={[0, 2.09, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <planeGeometry args={[2.13, 1.51]} />
      <meshStandardMaterial color={theme.water} transparent opacity={.24} depthWrite={false} roughness={.32} />
    </mesh>
    {donated.filter(fish => species.includes(fish)).map(fish => <ExhibitFish key={fish} fish={fish} join={join} />)}
  </group>;
}

/** Donated specimens live here; crafted models go on the brass shelf rather than back in the tank. */
export function HallAquarium({ donated, models }: { donated: readonly Fish[]; models: readonly Fish[] }) {
  const t = useTranslations("neonFishing");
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
    {[-.855, .855].map((dz, i) => (
      <mesh key={dz} position={[0, 1.42, dz]} renderOrder={i === 0 ? 1 : 4}>
        <planeGeometry args={[6.87, 1.65]} />
        <meshStandardMaterial color={i === 0 ? "#74aaa4" : "#b2e2de"} side={THREE.DoubleSide} transparent opacity={i === 0 ? .3 : .11} roughness={.3} depthWrite={false} />
      </mesh>
    ))}
    {HABITATS.map(theme => <Habitat key={theme.site} theme={theme} donated={donated} join={join} />)}
    {models.map((fish, i) => <ExhibitFish key={fish} fish={fish} replica
      displayX={(i - (models.length - 1) / 2) * Math.min(.55, 6.25 / Math.max(1, models.length - 1))} />)}
    <Html position={[0, 2.79, 0]} center distanceFactor={11} pointerEvents="none" zIndexRange={[20, 0]}>
      <span className="block rounded border border-[#c3a674] bg-[#233d40]/92 px-3 py-1 text-sm font-semibold whitespace-nowrap text-[#ffedc9]">
        {t("aquarium")}
      </span>
    </Html>
  </group>;
}
