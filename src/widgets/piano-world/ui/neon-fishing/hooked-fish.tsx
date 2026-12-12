"use client";

import { use, useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MeshStandardMaterial, type Mesh } from "three";
import { catchPose, type FishingMotion } from "@/entities/character";
import type { Fish } from "../../lib/neon-fishing";
import { prepareCaughtSpecimen, sizeCatch } from "./models/caught-specimen";

const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.06 });

// Keep the painted markings readable under moonlight while retaining the sun's modelling.
skin.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
    "#include <color_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.24;");
};

type CatchProps = { fish: Fish; tackleRef: RefObject<FishingMotion> };
export default function HookedFish({ fish, tackleRef }: CatchProps) {
  const model = use(prepareCaughtSpecimen(fish));
  const mesh = useRef<Mesh>(null);
  const gl = useThree(s => s.gl);
  const camera = useThree(s => s.camera);
  const scene = useThree(s => s.scene);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    mesh.current.updateMorphTargets();
    // The parent hides the hook until confirmation. Link the exact morph/light variant while waiting.
    if (!tackleRef.current.caught) void gl.compileAsync(mesh.current, camera, scene).catch(() => {});
    const state = tackleRef.current;
    const fitted = sizeCatch(model, fish, state.sample);
    mesh.current.scale.setScalar(fitted.scale);
    state.catchGrip = fitted.grip;
    // On a cold load the reel might already be back. Give the arriving model its full display beat.
    state.catchShownAt = state.caught ? Math.max(state.reelAt, Date.now() - 480) : undefined;
    return () => {
      state.catchGrip = undefined;
      state.catchShownAt = undefined;
    };
  }, [tackleRef, model, fish, gl, camera, scene]);
  useFrame(() => {
    if (!tackleRef.current.caught || !mesh.current?.morphTargetInfluences) return;
    const state = tackleRef.current;
    const now = Date.now();
    const pose = state.reduced ? null : catchPose(state, now);
    const t = (now - (state.catchShownAt ?? state.reelAt)) * 0.001;
    // One strong shake out of the water, then a small settling flick in the hands.
    const ray = fish === "mantaRay" || fish === "stingray";
    const rate = ray ? 6 : fish === "seahorse" ? 7 : 13 - 3.1 * (pose?.load ?? 0);
    const energy = pose ? (.86 - .70 * pose.hands) * (1 - pose.pocket)
      * (1 - .15 * Math.sin(5 * t) ** 2) : 0;
    const { sweep, finFlex } = model;
    if (sweep !== undefined) mesh.current.morphTargetInfluences[sweep] = Math.sin(t * rate) * energy * (ray ? .38 : 1);
    if (finFlex !== undefined) mesh.current.morphTargetInfluences[finFlex] = Math.sin(t * (ray ? 6 : rate * .85) + 0.65) * energy;
  });
  return <mesh ref={mesh} name={`caught-${fish}`} geometry={model.geometry} material={skin} dispose={null} />;
}
