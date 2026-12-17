"use client";

import { useEffect, useLayoutEffect } from "react";
import { useLoader, useThree } from "@react-three/fiber";
import { PMREMGenerator, type Light as SceneLight, type Material, type Mesh, type Texture } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { modelStats, reviewSheet, type ModelReview } from "./model-review";
import { RIG, type Light } from "./studio-lighting";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** Session snapshots are private to a revision, so their GPU resources can be released on replacement. */
export function SessionGlb({ url, light, reflections, onLoad }: {
  url: string; light: Light; reflections: boolean; onLoad: (review: ModelReview) => void;
}) {
  const { scene } = useLoader(GLTFLoader, url);
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const studio = useThree((state) => state.scene);
  useLayoutEffect(() => {
    if (!reflections) return;
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const map = generator.fromScene(room, 0.04);
    generator.dispose();
    room.dispose();
    studio.environment = map.texture;
    invalidate();
    return () => {
      studio.environment = null;
      map.dispose();
      invalidate();
    };
  }, [gl, invalidate, reflections, studio]);

  useLayoutEffect(() => {
    studio.environmentIntensity = RIG[light].environment;
    invalidate();
  }, [invalidate, light, studio]);

  useLayoutEffect(() => {
    scene.traverse((node) => { if ((node as SceneLight).isLight) node.visible = false; });
    onLoad({
      stats: modelStats(scene),
      sheet(name, labels) {
        try { return reviewSheet(gl, scene, studio.environment, name, labels); }
        finally { invalidate(); }
      },
    });
    invalidate();
  }, [gl, invalidate, onLoad, scene, studio]);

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
