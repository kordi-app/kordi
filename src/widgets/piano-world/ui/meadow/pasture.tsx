"use client";

import { useFrame, useLoader } from "@react-three/fiber";
import type { Vector3Like } from "three";
import { HallModelLoader } from "../hall-model-loader";
import { useWorldModelUrl } from "../world-model-url";
import { useBuilt } from "../island/shared";
import { buildPasture } from "./pasture-scene";

export function Pasture({ player }: { player: Vector3Like }) {
  // Share the cached meadow geometry across the gate.
  const wildflowers = useLoader(HallModelLoader, useWorldModelUrl("meadow.glb"));
  const farm = useLoader(HallModelLoader, useWorldModelUrl("pasture.glb"));
  const field = useBuilt(() => buildPasture(farm.scene, wildflowers.scene));
  useFrame(({ clock, camera }) => field.tick(player.x, player.z, clock.elapsedTime, camera));
  return <primitive object={field.group} />;
}
