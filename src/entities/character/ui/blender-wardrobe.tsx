"use client";

import { createContext, useContext, useCallback, useEffect, useSyncExternalStore } from "react";
import { Mesh, type BufferGeometry, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";

/** The studio supplies content-versioned URLs while the game uses the public paths. */
export const WardrobeModelUrls = createContext<((id: string) => string | undefined) | null>(null);

export type WardrobeMesh = { name: string; geometry: BufferGeometry; material: Material | Material[] };
const loaded = new Map<string, readonly WardrobeMesh[]>();
const requested = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

/** Load only the equipped pieces; all Kordis share their geometry and finishes. */
export function useWardrobeSculpt(id: string) {
  const url = useContext(WardrobeModelUrls)?.(id) ?? `/world/wardrobe/${id}.glb`;
  const subscribe = useCallback((callback: () => void) => {
    const set = listeners.get(url) ?? new Set();
    set.add(callback);
    listeners.set(url, set);
    return () => {
      set.delete(callback);
      if (!set.size) listeners.delete(url);
    };
  }, [url]);
  const getSnapshot = useCallback(() => loaded.get(url) ?? null, [url]);
  useEffect(() => {
    if (requested.has(url)) return;
    requested.add(url);
    void new GLTFLoader().loadAsync(url).then(({ scene }) => {
      if (scene.children.length === 0) return;
      scene.updateMatrixWorld(true);
      const meshes: WardrobeMesh[] = [];
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
        markModel(geometry, `wardrobe/${id}.glb`);
        const name = object.name.startsWith(`${id}_`) ? object.name.slice(id.length + 1) : object.name;
        meshes.push({ name, geometry, material: object.material });
      });
      if (meshes.length > 0) {
        loaded.set(url, meshes);
        listeners.get(url)?.forEach((callback) => callback());
      }
    }).catch(() => { /* The original in-game mesh is still available offline. */ });
  }, [id, url]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function SculptMeshes({ parts }: { parts: readonly WardrobeMesh[] }) {
  return (
    <group dispose={null}>
      {parts.map(({ name, geometry, material }, i) =>
        <mesh key={`${name}/${i}`} geometry={geometry} material={material} castShadow />,
      )}
    </group>
  );
}
