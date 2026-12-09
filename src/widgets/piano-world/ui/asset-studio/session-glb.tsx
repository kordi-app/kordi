"use client";

import { useEffect, useLayoutEffect } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import type { Material, Mesh, Texture } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Session snapshots are private to a revision, so their GPU resources can be released on replacement. */
export function SessionGlb({ url }: { url: string }) {
  const { scene } = useLoader(GLTFLoader, url);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => { invalidate(); }, [invalidate, scene]);

  useEffect(() => () => {
    const materials = new Set<Material>();
    const textures = new Set<Texture>();
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
    });
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    useLoader.clear(GLTFLoader, url);
  }, [scene, url]);

  return <primitive object={scene} dispose={null} />;
}
