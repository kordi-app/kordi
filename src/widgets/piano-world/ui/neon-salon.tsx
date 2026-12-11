"use client";

import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { Mesh, PlaneGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { SALON_HOUSE } from "../engine/neon-salon";
import { useBuilt } from "./island/shared";
import { useWorldModelUrl } from "./world-model-url";

function VanityGlass() {
  const glass = useBuilt(() => {
    const plane = new PlaneGeometry(3.44, 2.40);
    const mirror = new Reflector(plane, {
      color: 0xc3d4df, textureWidth: 512, textureHeight: 384, clipBias: .003, multisample: 0,
    });
    return { mirror, dispose() { mirror.dispose(); plane.dispose(); } };
  });
  return <primitive object={glass.mirror} position={[0, 2, -3.341]} dispose={null} />;
}

export function NeonSalon({ interior = false }: { interior?: boolean }) {
  const { scene } = useLoader(GLTFLoader, useWorldModelUrl("neon-salon.glb"));
  const prop = useMemo(() => {
    const model = scene.getObjectByName(interior ? "SalonRoom" : "SalonFront")!.clone();
    model.traverse(o => { if (o instanceof Mesh) { o.castShadow = true; o.receiveShadow = true; } });
    return model;
  }, [scene, interior]);
  return <group position={interior ? [0, 0, 0] : [SALON_HOUSE.x, 0, SALON_HOUSE.z]}>
    <primitive object={prop} dispose={null} />
    {interior && <VanityGlass />}
  </group>;
}
