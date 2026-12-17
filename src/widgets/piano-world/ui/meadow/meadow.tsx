"use client";

import { useFrame, useLoader } from "@react-three/fiber";
import type { Vector3Like } from "three";
import { HallModelLoader } from "../hall-model-loader";
import { useWorldModelUrl } from "../world-model-url";
import { useBuilt } from "../island/shared";
import { buildMeadow } from "./field";

export function Meadow({ player }: { player: Vector3Like }) {
  const model = useLoader(HallModelLoader, useWorldModelUrl("meadow.glb"));
  const field = useBuilt(() => buildMeadow(model.scene));
  useFrame(({ clock, camera }) => {
    field.tick(player.x, player.z, clock.elapsedTime, camera);
  });
  return <primitive object={field.group} />;
}
