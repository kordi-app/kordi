"use client";

import { useEffect, useMemo, useRef } from "react";
import { useForeground } from "../foreground";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CAVE, CLIFF, CRYSTALS, HARP, hash, islandHits } from "../../engine/island";
import { POOL } from "../../engine/water";
import { FallsSpray } from "./falls-spray";
import { Cascade } from "./cascade";
import { insidePassage, lookingOutThroughArch } from "./harp-camera";
import { CrystalPassage, PassageLining } from "./crystal-passage";
import { cascadeProfile } from "./cascade-shape";
import { useHallFallsMeshes } from "./hall-falls-assets";
import { grassTuft } from "./ground-plants";
import { RavineCliff } from "./ravine-cliff";
import { FallsTrail } from "./falls-trail";
import { buildHarpWood, buildHarpBrass, buildHarpStrings } from "./harp-model";
import { GOLD, mergeParts, paint, sinceHit, useBuilt } from "./shared";
import { poolRadius } from "./pool-shore";
import { Water } from "./water";

const POOL_SHORE: [number, number, number, number] = [POOL.x, POOL.z, POOL.r, CLIFF.front];

const CRYSTAL_TAGS = CRYSTALS.map((_, i) => `crystal:${i}`);
const HARP_Z = (HARP.zMin + HARP.zMax) / 2;

/**
 * Small shards clustered round each singing crystal (one mesh), coloured like
 * their crystal and glowing faintly in their own colour.
 */
function shardsGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  CRYSTALS.forEach((crystal, i) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + hash(i * 7 + k, 81) * 0.8;
      const h = 0.25 + hash(i * 7 + k, 82) * 0.3;
      const shard = new THREE.OctahedronGeometry(1, 0)
        .scale(0.11, h, 0.11)
        .rotateZ(-0.45) // lean outward…
        .rotateY(-a) // …away from the big crystal
        .translate(crystal.x + Math.cos(a) * 0.5, h * 0.55, crystal.z + Math.sin(a) * 0.5);
      parts.push(paint(shard, new THREE.Color(crystal.color).offsetHSL(0, 0, -0.08 * hash(k, 83))));
    }
  });
  return mergeParts(parts);
}

/** A standard material whose emissive takes the vertex colour, so each shard glows in its own hue. */
function shardMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: "#ffffff", emissiveIntensity: 0.45, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;",
    );
  };
  material.customProgramCacheKey = () => "harp-shards";
  return material;
}

export function HarpFalls({ hall = false, player }: { hall?: boolean; player?: THREE.Vector3Like }) {
  const models = useHallFallsMeshes();
  const foreground = useForeground(models);
  const exterior = useRef<THREE.Group>(null);
  const passage = useForeground();
  const interior = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Group>(null);
  const poolGeometry = useMemo(() => {
    if (models) return models.Ravine_Pool;
    const geometry = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
    const position = geometry.getAttribute("position");
    for (let i = 1; i < position.count; i++) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const radius = poolRadius(POOL.r, Math.atan2(z, x));
      position.setXYZ(i, x * radius, 0, z * radius);
    }
    return geometry;
  }, [models]);
  useEffect(() => {
    if (!models) return () => poolGeometry.dispose();
  }, [models, poolGeometry]);
  const strings = useBuilt(buildHarpStrings);
  const crystals = useRef<(THREE.Mesh | null)[]>([]);
  const harpWood = useBuilt(buildHarpWood);
  const harpBrass = useBuilt(buildHarpBrass);
  const shards = useBuilt(shardsGeometry);
  const shardGlow = useBuilt(shardMaterial);
  const bankGrass = useMemo(() => {
    // Tufts outside the two stony banks, leaving the path and the water clear.
    const parts = [];
    for (const side of [0.44, 2.60]) {
      for (let i = 0; i < 7; i++) {
        const angle = side + (i - 3) * 0.095;
        const radius = poolRadius(POOL.r, angle) + 0.34 + hash(i, 302) * 0.37;
        const scale = 0.58 + hash(i, 303) * 0.52;
        parts.push((models?.Meadow_Grass_Low.clone() ?? grassTuft(false)).scale(scale, scale, scale).rotateY(i * 2.4)
          .translate(POOL.x + Math.cos(angle) * radius, 0.017, POOL.z + Math.sin(angle) * radius));
      }
    }
    return mergeParts(parts);
  }, [models]);
  useEffect(() => () => bankGrass.dispose(), [bankGrass]);
  useFrame(({ clock, camera }) => {
    if (interior.current && exterior.current && mouth.current && player && hall) {
      // Switch whole surfaces at the water. A clipped waterfall or cliff exposes the meadow.
      const inside = insidePassage(player);
      const exiting = lookingOutThroughArch(player, camera.position);
      interior.current.visible = inside;
      exterior.current.visible = !inside && !exiting;
      mouth.current.visible = inside ? camera.position.z < CLIFF.front : !exiting;
    }
    const now = clock.elapsedTime;
    strings.update(islandHits, now);
    CRYSTALS.forEach((_, i) => {
      const mesh = crystals.current[i];
      if (!mesh) return;
      const t = sinceHit(CRYSTAL_TAGS[i], now);
      mesh.rotation.y = now * 0.6 + i;
      (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + (t < 2 ? Math.exp(-t * 2) * 2 : 0);
    });
  });

  const caveWidth = CAVE.x1 - CAVE.x0;
  return (
    <>
      <group ref={exterior}>
        <group ref={foreground}>
          <RavineCliff models={models} hall={hall} />
          <FallsTrail />
        </group>
      </group>
      <mesh geometry={bankGrass} receiveShadow>
        <meshStandardMaterial color="#88a66d" vertexColors side={THREE.DoubleSide} roughness={0.89} />
      </mesh>
      {models && <mesh geometry={models.Rubble_Chip} position={[POOL.x + 2.63, 0.04, POOL.z + 2.2]} scale={0.19}>
        <meshStandardMaterial color="#9ba094" vertexColors roughness={0.93} />
      </mesh>}
      <Water kind="pool" geometry={poolGeometry} shore={POOL_SHORE} position={[POOL.x, POOL.level, POOL.z]} />
      <group ref={mouth}>
        <Cascade sheet={models?.Cascade_Sheet} foam={models?.Cascade_Impact} x={POOL.x} front={CLIFF.front} top={CLIFF.top} level={POOL.level} width={caveWidth + 0.52} />
        {/* mist rising and droplets thrown out where the water lands (one mesh, alive in its shader) */}
        <FallsSpray position={[POOL.x, POOL.level, CLIFF.front + cascadeProfile(1).forward - 0.18]} halfWidth={caveWidth / 2} />
        {/* The harp standing in the spray: carved wood, brass and glowing strings. */}
        <group position={[0, 0, HARP_Z]}>
          <primitive object={strings.mesh} />
          <mesh geometry={harpWood} castShadow receiveShadow>
            <meshStandardMaterial color="#8c472a" roughness={0.38} />
          </mesh>
          <mesh geometry={harpBrass}>
            <meshStandardMaterial color={GOLD} roughness={0.32} metalness={0.42} />
          </mesh>
        </group>
      </group>
      <group ref={interior} visible={!hall}>
        <PassageLining hall={hall} />
        <group ref={passage}>
          <CrystalPassage />
          {/* singing crystals in the cave */}
          {CRYSTALS.map((crystal, i) => (
            <mesh
              key={i}
              ref={(el) => {
                crystals.current[i] = el;
              }}
              position={[crystal.x, 0.75, crystal.z]}
              scale={[0.45, 0.8, 0.45]}
            >
              <octahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={crystal.color} emissive={crystal.color} emissiveIntensity={0.6} roughness={0.15} />
            </mesh>
          ))}
          <mesh geometry={shards} material={shardGlow} />
        </group>
      </group>
    </>
  );
}
