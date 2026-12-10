"use client";

import { use, useLayoutEffect, type RefObject } from "react";
import { MeshStandardMaterial } from "three";
import type { FishingMotion } from "@/entities/character";
import type { Fish } from "../../lib/neon-fishing";
import { prepareCaughtSpecimen } from "./models/caught-specimen";

const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.06 });

export default function HookedFish({ fish, tackleRef }: { fish: Fish; tackleRef: RefObject<FishingMotion> }) {
  const model = use(prepareCaughtSpecimen(fish));
  useLayoutEffect(() => {
    const state = tackleRef.current;
    state.catchGrip = model.grip;
    // On a cold load the reel might already be back. Give the arriving model its full display beat.
    state.catchShownAt = Math.max(state.reelAt, Date.now() - 480);
    return () => {
      state.catchGrip = undefined;
      state.catchShownAt = undefined;
    };
  }, [tackleRef, model]);
  return <mesh name={`caught-${fish}`} geometry={model.geometry} material={skin} dispose={null} />;
}
