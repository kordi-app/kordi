"use client";

import { useEffect, useState } from "react";
import { Mesh, type BufferGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Reuse immutable geometries between their consumers without suspending the world scene. */
export function makeSceneMeshesHook<const Parts extends readonly string[]>(url: string, names: Parts) {
  type Kit = Record<Parts[number], BufferGeometry>;
  let loaded: Kit | null = null;
  let inFlight: Promise<Kit> | null = null;

  function load() {
    if (loaded) return Promise.resolve(loaded);
    inFlight ??= new GLTFLoader().loadAsync(url).then(({ scene }) => {
      const entries = names.map((name) => {
        const mesh = scene.getObjectByName(name);
        if (!(mesh instanceof Mesh)) throw new Error(`Missing model part ${name} in ${url}`);
        return [name, mesh.geometry] as const;
      });
      loaded = Object.fromEntries(entries) as Kit;
      return loaded;
    }).finally(() => { inFlight = null; });
    return inFlight;
  }

  return function useSceneMeshes() {
    const [meshes, setMeshes] = useState(loaded);
    useEffect(() => {
      let active = true;
      load().then((value) => { if (active) setMeshes(value); }).catch(() => {
        // Fallback meshes remain in the scene if the download is interrupted.
      });
      return () => { active = false; };
    }, []);
    return meshes;
  };
}
