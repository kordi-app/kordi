"use client";

import { use, useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshStandardMaterial, type Mesh } from "three";
import { catchPose, type FishingMotion } from "@/entities/character";
import type { Fish } from "../../lib/neon-fishing";
import { prepareCaughtSpecimen } from "./models/caught-specimen";

const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.06 });

export default function HookedFish({ fish, tackleRef }: { fish: Fish; tackleRef: RefObject<FishingMotion> }) {
  const model = use(prepareCaughtSpecimen(fish));
  const mesh = useRef<Mesh>(null);
  useLayoutEffect(() => {
    mesh.current?.updateMorphTargets();
    const state = tackleRef.current;
    state.catchGrip = model.grip;
    // On a cold load the reel might already be back. Give the arriving model its full display beat.
    state.catchShownAt = Math.max(state.reelAt, Date.now() - 480);
    return () => {
      state.catchGrip = undefined;
      state.catchShownAt = undefined;
    };
  }, [tackleRef, model]);
  useFrame(() => {
    if (!mesh.current?.morphTargetInfluences) return;
    const state = tackleRef.current;
    const now = Date.now();
    const pose = state.reduced ? null : catchPose(state, now);
    const t = (now - (state.catchShownAt ?? state.reelAt)) * 0.001;
    // One strong shake out of the water, then a small settling flick in the hands.
    const energy = pose ? (0.86 - 0.70 * pose.hands) * (1 - pose.pocket) : 0;
    const { sweep, finFlex } = model;
    if (sweep !== undefined) mesh.current.morphTargetInfluences[sweep] = Math.sin(t * 11.5) * energy;
    if (finFlex !== undefined) mesh.current.morphTargetInfluences[finFlex] = Math.sin(t * (fish === "mantaRay" ? 6 : 9) + 0.65) * energy;
  });
  return <mesh ref={mesh} name={`caught-${fish}`} geometry={model.geometry} material={skin} dispose={null} />;
}
