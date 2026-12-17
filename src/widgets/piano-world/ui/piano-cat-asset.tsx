"use client";

import { Component, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import { AnimationMixer, MathUtils, type AnimationAction, type Mesh } from "three";
import { HallModelLoader, reducedGeometry } from "./hall-model-loader";
import { SUN_ONLY } from "./frame/scenery";
import { markModel } from "@/shared/lib/model-source";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { PianoCatModel, type CatPose } from "./piano-cat-model";
import { useWorldModelUrl } from "./world-model-url";

const CLIPS = ["Idle", "Walk", "Sit", "Pet"] as const;
export type CatPreviewMotion = "idle" | "walk" | "sit" | "pet";

type TabbyProps = { pose: RefObject<CatPose>; hallShadows?: boolean };

function RiggedTabby({ url, pose, hallShadows }: TabbyProps & { url: string }) {
  const gltf = useLoader(HallModelLoader, url);
  const { model, clips, setBlink } = useMemo(() => {
    const model = clone(gltf.scene);
    let body: Mesh | undefined;
    const lids: { values: number[]; index: number }[] = [];
    model.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh) {
        markModel(mesh.geometry, "models/piano-tabby.glb");
        if (hallShadows && reducedGeometry(mesh.geometry)) body = mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const blink = mesh.morphTargetDictionary?.Blink;
        if (blink !== undefined && mesh.morphTargetInfluences) {
          lids.push({ values: mesh.morphTargetInfluences, index: blink });
        }
      }
    });
    if (body) {
      // The continuous skin already includes the ears, paws and tail. The
      // separate eye, whisker and blush details stay in the colour pass only.
      const skin = body;
      const caster = skin.clone(false);
      caster.name = "tabby-shadow";
      caster.geometry = reducedGeometry(skin.geometry)!;
      caster.layers.mask = SUN_ONLY;
      caster.receiveShadow = false;
      model.traverse(o => { if (o.castShadow) o.castShadow = false; });
      skin.parent!.add(caster);
    }
    const clips = CLIPS.map((name) => {
      const clip = gltf.animations.find((clip) => clip.name === name);
      if (!clip) throw new Error(`Missing tabby animation: ${name}`);
      return clip;
    });
    const setBlink = (amount: number) => {
      for (const lid of lids) lid.values[lid.index] = amount;
    };
    return { model, clips, setBlink };
  }, [gltf, hallShadows]);
  const runtime = useRef<{ mixer: AnimationMixer; actions: AnimationAction[] } | null>(null);
  const blend = useRef({ sit: 0, pet: 0, sitTime: 0, petTime: 0 });

  useLayoutEffect(() => {
    const mixer = new AnimationMixer(model);
    const actions = clips.map((clip) => mixer.clipAction(clip));
    runtime.current = { mixer, actions };
    actions.forEach((action, i) => { action.setEffectiveWeight(i === 0 ? 1 : 0).play(); });
    mixer.update(0);
    return () => {
      runtime.current = null;
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
    };
  }, [clips, model]);

  useFrame(({ clock }, rawDelta) => {
    if (!runtime.current) return;
    const s = pose.current;
    const b = blend.current;
    const dt = Math.min(rawDelta, 0.05);
    const { mixer, actions: [idle, walk, sit, pet] } = runtime.current;
    b.sit = MathUtils.damp(b.sit, s.sitting ? 1 : 0, 12, dt);
    b.pet = MathUtils.damp(b.pet, s.petting ? 1 : 0, 14, dt);
    b.sitTime = s.sitting ? Math.min(sit.getClip().duration - 1e-4, b.sitTime + dt) : b.sit > 0.01 ? b.sitTime : 0;
    b.petTime = s.petting ? (b.petTime + dt) % pet.getClip().duration : 0;
    // The game advances phase from distance traveled. The GLB never moves the root across the map.
    walk.time = s.phase * walk.getClip().duration;
    idle.time = clock.elapsedTime % idle.getClip().duration;
    sit.time = b.sitTime;
    pet.time = b.petTime;
    const standing = (1 - b.sit) * (1 - b.pet);
    idle.setEffectiveWeight(standing * (1 - s.walking));
    walk.setEffectiveWeight(standing * s.walking);
    sit.setEffectiveWeight(b.sit * (1 - b.pet));
    pet.setEffectiveWeight(b.pet);
    mixer.update(0);

    const blink = 1 - MathUtils.smoothstep(Math.abs(clock.elapsedTime % 5.7 - 4.6), 0.025, 0.16);
    setBlink(Math.max(blink, MathUtils.smoothstep(b.pet, 0.2, 0.98)));
  });

  return <primitive object={model} dispose={null} />;
}

class CatLoadBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function PianoCatAsset({ pose, hallShadows }: TabbyProps) {
  const modelUrl = useWorldModelUrl("piano-tabby.glb");
  return <CatLoadBoundary key={modelUrl} fallback={<PianoCatModel pose={pose} />}>
    <Suspense fallback={null}><RiggedTabby url={modelUrl} pose={pose} hallShadows={hallShadows} /></Suspense>
  </CatLoadBoundary>;
}
