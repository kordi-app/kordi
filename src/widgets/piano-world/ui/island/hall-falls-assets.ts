"use client";

import { useEffect, useState } from "react";
import { Mesh, type BufferGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const HALL_FALLS_PARTS = [
  "Meadow_Grass", "Meadow_Grass_Low", "Bramble", "Bramble_Low", "Slate_Boulder", "Shore_Stone",
  "Rubble_Chip", "Ravine_Cliff", "Ravine_Pool", "Cascade_Sheet", "Cascade_Impact",
  "Forest_Organ", "Forest_Organ_Mouth", "Forest_Organ_Growth",
] as const;
export type HallFallsMeshes = Record<(typeof HALL_FALLS_PARTS)[number], BufferGeometry>;

let loaded: HallFallsMeshes | null = null;
let inFlight: Promise<HallFallsMeshes> | null = null;

function loadHallFalls() {
  if (loaded) return Promise.resolve(loaded);
  inFlight ??= new GLTFLoader().loadAsync("/world/models/hall-falls.glb").then(({ scene }) => {
    const entries = HALL_FALLS_PARTS.map((name) => {
      const mesh = scene.getObjectByName(name);
      if (!(mesh instanceof Mesh)) throw new Error(`Missing Hall model ${name}`);
      return [name, mesh.geometry] as const;
    });
    loaded = Object.fromEntries(entries) as HallFallsMeshes;
    return loaded;
  }).finally(() => { inFlight = null; });
  return inFlight;
}

/** One shared asset for both the instanced understory and the ravine. Never block the world on it. */
export function useHallFallsMeshes() {
  const [meshes, setMeshes] = useState(loaded);
  useEffect(() => {
    let active = true;
    loadHallFalls().then((value) => { if (active) setMeshes(value); }).catch(() => {
      // Keep the procedural scenery visible if the download is interrupted.
    });
    return () => { active = false; };
  }, []);
  return meshes;
}
