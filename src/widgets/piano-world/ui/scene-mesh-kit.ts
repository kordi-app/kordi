"use client";

import { useEffect, useState } from "react";
import { Mesh, type BufferGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";
import { useWorldModelUrl } from "./world-model-url";

/** Reuse immutable geometries between their consumers without suspending the world scene. */
export function makeSceneMeshesHook<const Parts extends readonly string[]>(
  file: string,
  names: Parts,
  requiredAttributes: readonly string[] = [],
) {
  type Kit = Record<Parts[number], BufferGeometry>;
  const loaded = new Map<string, Kit>();
  const pending = new Map<string, Promise<Kit>>();

  function load(url: string) {
    const cached = loaded.get(url);
    if (cached) return Promise.resolve(cached);
    const request = pending.get(url);
    if (request) return request;
    const next = new GLTFLoader().loadAsync(url).then(({ scene }) => {
      const entries = names.map((name) => {
        const mesh = scene.getObjectByName(name);
        if (!(mesh instanceof Mesh)) throw new Error(`Missing model part ${name} in ${url}`);
        for (const attribute of requiredAttributes) {
          if (!mesh.geometry.hasAttribute(attribute)) throw new Error(`Missing ${attribute} on ${name} in ${url}`);
        }
        const lod = name.endsWith("_Low") ? "low" : names.includes(name + "_Low") ? "high" : undefined;
        markModel(mesh.geometry, "models/" + file, lod);
        return [name, mesh.geometry] as const;
      });
      const kit = Object.fromEntries(entries) as Kit;
      loaded.set(url, kit);
      return kit;
    }).finally(() => { pending.delete(url); });
    pending.set(url, next);
    return next;
  }

  return function useSceneMeshes() {
    const url = useWorldModelUrl(file);
    const [result, setResult] = useState(() => ({ url, kit: loaded.get(url) ?? null }));
    useEffect(() => {
      let active = true;
      load(url).then((kit) => {
        if (active) setResult((current) => current.url === url && current.kit === kit ? current : { url, kit });
      }).catch(() => {
        // Fallback meshes remain in the scene if the download is interrupted.
      });
      return () => { active = false; };
    }, [url]);
    return result.url === url ? result.kit : loaded.get(url) ?? null;
  };
}
