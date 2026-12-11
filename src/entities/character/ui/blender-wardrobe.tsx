"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { Mesh, type BufferGeometry, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type WardrobeMesh = { name: string; geometry: BufferGeometry; material: Material | Material[] };
const loaded = new Map<string, readonly WardrobeMesh[]>();
const requested = new Set<string>();
const listeners = new Map<string, Set<() => void>>();

/** Load only the equipped pieces; all Kordis share their geometry and finishes. */
export function useWardrobeSculpt(id: string) {
  const subscribe = useCallback((callback: () => void) => {
    const set = listeners.get(id) ?? new Set();
    set.add(callback);
    listeners.set(id, set);
    return () => {
      set.delete(callback);
      if (!set.size) listeners.delete(id);
    };
  }, [id]);
  const getSnapshot = useCallback(() => loaded.get(id) ?? null, [id]);
  useEffect(() => {
    if (requested.has(id)) return;
    requested.add(id);
    void new GLTFLoader().loadAsync(`/world/wardrobe/${id}.glb`).then(({ scene }) => {
      if (scene.children.length === 0) return;
      scene.updateMatrixWorld(true);
      const meshes: WardrobeMesh[] = [];
      scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
        const name = object.name.startsWith(`${id}_`) ? object.name.slice(id.length + 1) : object.name;
        meshes.push({ name, geometry, material: object.material });
      });
      if (meshes.length > 0) {
        loaded.set(id, meshes);
        listeners.get(id)?.forEach((callback) => callback());
      }
    }).catch(() => { /* The original in-game mesh is still available offline. */ });
  }, [id]);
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
