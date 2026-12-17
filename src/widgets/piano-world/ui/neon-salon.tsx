"use client";

import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { Mesh, PlaneGeometry } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";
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
    model.traverse(o => {
      if (!(o instanceof Mesh)) return;
      markModel(o.geometry, "models/neon-salon.glb");
      o.castShadow = true;
      o.receiveShadow = true;
    });
    return model;
  }, [scene, interior]);
  return <group position={interior ? [0, 0, 0] : [SALON_HOUSE.x, 0, SALON_HOUSE.z]}>
    <primitive object={prop} dispose={null} />
    {interior ? <>
      <VanityGlass />
      <pointLight position={[-2.2, 2.7, -1.5]} color="#9cf8f3" intensity={16} distance={8} decay={2} />
      <pointLight position={[2.4, 2.6, -1.2]} color="#ffa9cc" intensity={18} distance={8} decay={2} />
    </> : <pointLight position={[0, 2.75, 2.0]} color="#b7fff0" intensity={6} distance={4} decay={2} />}
  </group>;
}
