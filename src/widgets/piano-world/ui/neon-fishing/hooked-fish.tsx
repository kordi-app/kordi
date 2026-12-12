"use client";

import { use, useMemo, useLayoutEffect, useRef, type RefObject } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { TextureLoader, SRGBColorSpace, MeshStandardMaterial, type Mesh } from "three";
import { catchPose, type FishingMotion } from "@/entities/character";
import type { Fish } from "../../lib/neon-fishing";
import { isObservation } from "../../lib/fishing-encounter";
import { prepareCaughtSpecimen } from "./models/caught-specimen";

const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.06 });

// Keep the painted markings readable under moonlight while retaining the sun's modelling.
skin.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
    "#include <color_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.24;");
};

type CatchProps = { fish: Fish; tackleRef: RefObject<FishingMotion> };
export default function HookedFish(props: CatchProps) {
  return isObservation(props.fish) ? <RecordCard {...props} /> : <Specimen {...props} />;
}

function RecordCard({ fish, tackleRef }: CatchProps) {
  const texture = useLoader(TextureLoader, `/world/fish/${fish}.webp`);
  const plate = useMemo(() => {
    const copy = texture.clone();
    copy.colorSpace = SRGBColorSpace;
    return copy;
  }, [texture]);
  useLayoutEffect(() => () => plate.dispose(), [plate]);
  useLayoutEffect(() => {
    const state = tackleRef.current;
    state.catchGrip = { mouth: [0, .12, 0], clearance: [.35, .22, .02], belly: .08, palmSpan: .20, effort: .12 };
    state.catchShownAt = state.caught ? Math.max(state.reelAt, Date.now() - 480) : undefined;
    return () => { state.catchGrip = undefined; state.catchShownAt = undefined; };
  }, [plate, tackleRef]);
  return <group name={`record-${fish}`}>
    <mesh><boxGeometry args={[.7, .44, .035]} /><meshStandardMaterial color="#f4e9cb" /></mesh>
    <mesh position={[0, .012, .019]}><planeGeometry args={[.62, .34]} />
      <meshBasicMaterial map={plate} transparent depthWrite={false} /></mesh>
  </group>;
}

function Specimen({ fish, tackleRef }: CatchProps) {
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
    state.catchGrip = model.grip;
    // On a cold load the reel might already be back. Give the arriving model its full display beat.
    state.catchShownAt = state.caught ? Math.max(state.reelAt, Date.now() - 480) : undefined;
    return () => {
      state.catchGrip = undefined;
      state.catchShownAt = undefined;
    };
  }, [tackleRef, model, gl, camera, scene]);
  useFrame(() => {
    if (!tackleRef.current.caught || !mesh.current?.morphTargetInfluences) return;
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
