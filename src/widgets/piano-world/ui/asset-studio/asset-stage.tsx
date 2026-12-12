"use client";

import { lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Box3, Raycaster, Vector2, type Box3Helper, type Group, type Mesh, type PerspectiveCamera } from "three";
import { CrownMesh, KordiModel, WhaleSculpt, type KordiMotion } from "@/entities/character/three";
import type { Appearance, TailorLook } from "@/entities/character/catalog";
import type { Fish } from "../../lib/neon-fishing";
import { buildFishModel } from "../neon-fishing/models/specimen";
import { CLIP_SECONDS, FRAME_COUNT, samplePose, type Clip } from "./motion";
import { addSwimTargets } from "./fish-motion";
import { buildLamp, disposeLamp } from "./lamp-model";
import { LAMP_COLORS, type LampRecipe } from "./lamp-recipe";
import { SceneEditor, fitDistance, type Framing, type NodeRow, type Selection, type Transform } from "./scene-editor";
import { REGIONS } from "../../engine/regions";
import type { CatPreviewMotion } from "../piano-cat-asset";
import type { WorldAsset } from "./world-asset-view";

const WorldAssetView = lazy(() => import("./world-asset-view").then((m) => ({ default: m.WorldAssetView })));
const SessionGlb = lazy(() => import("./session-glb").then((m) => ({ default: m.SessionGlb })));

export const CROWNS = { crown: "gold", "star-crown": "star", "flame-crown": "flame", "tide-crown": "tide", "chrono-crown": "chrono", "maestro-crown": "maestro" } as const;
export type CrownId = keyof typeof CROWNS;
export type Asset =
  | { kind: "character"; appearance: Appearance; tailoring: TailorLook }
  | { kind: "crown"; id: CrownId }
  | { kind: "pet" }
  | { kind: "fish"; id: Fish }
  | { kind: "lamp"; recipe: LampRecipe }
  | { kind: "session-glb"; id: string; url: string }
  | WorldAsset;

export const isWorldAsset = (asset: Asset): asset is WorldAsset => asset.kind === "region" || asset.kind === "prop" || asset.kind === "portal";

export const LIGHTS = ["studio", "dusk", "night"] as const;
export type Light = (typeof LIGHTS)[number];
const RIG = {
  studio: { backdrop: "#303943", floor: "#424c56", sky: "#ffffff", ground: "#afafbd", hemi: 1.65, key: "#fff2dd", strength: 2.25, rim: "#cce6ff", glow: 0 },
  dusk: { backdrop: "#45323d", floor: "#5c454d", sky: "#ffcaab", ground: "#6e4255", hemi: 0.95, key: "#ffab6c", strength: 2, rim: "#bcb0ff", glow: 0.35 },
  night: { backdrop: "#161c30", floor: "#242c45", sky: "#9ab1ff", ground: "#41345c", hemi: 0.55, key: "#a9c4ff", strength: 0.68, rim: "#9b9fff", glow: 1 },
};

export type View = { yaw: number; pitch: number; zoom: number };
export const HOME_VIEW: View = { yaw: 24, pitch: 12, zoom: 100 };
export type StageHandle = {
  redraw: () => void;
  png: (save: (blob: Blob | null) => void) => void;
  pick: (x: number, y: number) => Selection | null;
  read: (selection: Selection) => Transform | null;
  set: (selection: Selection, value: Transform) => void;
  reset: (selection: Selection) => Transform | null;
  focus: (selection: Selection | null) => void;
};

type StageProps = {
  editorCanvas?: { background: string; grid: boolean };
  asset: Asset;
  view: View;
  light: Light;
  clip: Clip;
  playing: boolean;
  active?: boolean;
  catMotion?: CatPreviewMotion;
  selection?: Selection | null;
  onNodes?: (rows: NodeRow[]) => void;
  frameRef: RefObject<number>;
  handleRef: RefObject<StageHandle | null>;
  onFrame: (frame: number) => void;
  onReady: (ready: boolean) => void;
  unavailable: string;
};

function StudioFish({ id, motion, swimming }: { id: Fish; motion: RefObject<KordiMotion>; swimming: boolean }) {
  const drift = useRef<Group>(null);
  const specimen = useRef<Mesh>(null);
  const geometry = useMemo(() => {
    const mesh = buildFishModel(id);
    mesh.computeBoundingSphere();
    const scale = 1 / Math.max(mesh.boundingSphere?.radius ?? 0, 0.01);
    mesh.scale(scale, scale, scale);
    addSwimTargets(mesh, id);
    return mesh;
  }, [id]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    const phase = motion.current.phase;
    const blend = specimen.current?.morphTargetInfluences;
    if (!blend || !drift.current) return;
    blend[0] = swimming ? Math.sin(phase) : 0;
    blend[1] = swimming ? Math.cos(phase) : 0;
    drift.current.position.y = swimming ? Math.sin(phase) * 0.075 : 0;
    drift.current.rotation.y = swimming ? Math.sin(phase) * 0.12 : 0;
    drift.current.rotation.x = swimming ? Math.cos(phase) * 0.07 : 0;
  });
  return (
    <group ref={drift}>
      <mesh ref={specimen} name={`specimen-${id}`} args={[geometry]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.66} metalness={0.04} />
      </mesh>
    </group>
  );
}

function baseFraming(asset: Asset): Framing {
  if (asset.kind === "lamp") {
    const { height, reach } = asset.recipe;
    return { center: [0, height * 0.5, 0], radius: Math.hypot(height * 0.5, reach + 0.35, 0.29) };
  }
  if (asset.kind !== "region") return { center: [0, 0.8, 0], radius: 1.6 };
  const region = REGIONS[asset.id];
  const bounds = region.bounds ?? region.course?.bounds ?? { x: 37, zMin: -12, zMax: 13 };
  const highest = region.course?.platforms.at(-1)?.y ?? 0;
  return { center: [0, Math.max(1, highest * 0.36), (bounds.zMin + bounds.zMax) / 2], radius: Math.max(bounds.x, (bounds.zMax - bounds.zMin) / 2, highest) * 0.85 };
}

function LampModel({ recipe, light }: { recipe: LampRecipe; light: Light }) {
  const model = useMemo(() => buildLamp(recipe), [recipe]);
  useEffect(() => () => disposeLamp(model), [model]);
  return <>
    <primitive object={model} dispose={null} />
    {light === "night" && <directionalLight color="#9db6df" intensity={0.72} position={[-2, 2, 3]} />}
    {recipe.lit && Array.from({ length: recipe.arms }, (_, arm) => <pointLight key={arm} color={LAMP_COLORS[recipe.color]}
      intensity={light === "night" ? 8 : 2} distance={10} position={[recipe.reach * (arm ? -1 : 1), recipe.height - 0.67, 0]} />)}
  </>;
}

function Scene({ editorCanvas, asset, view, light, clip, playing, active = false, catMotion, selection, frameRef, handleRef, onFrame, onReady, onNodes }: Omit<StageProps, "unavailable">) {
  const stage = useRef<Group>(null);
  const root = useRef<Group>(null);
  const motion = useRef<KordiMotion>({ phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 });
  const stroke = useRef(0);
  const reportAt = useRef(0);
  const capture = useRef<((blob: Blob | null) => void) | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const get = useThree((state) => state.get);
  const editor = useMemo(() => new SceneEditor(), []);
  const ray = useMemo(() => new Raycaster(), []);
  const pointer = useMemo(() => new Vector2(), []);
  const outline = useMemo(() => new Box3(), []);
  const helper = useRef<Box3Helper>(null);
  const focus = useRef<Framing | null>(null);
  const defaultFocus = useRef<Framing | null>(null);
  const scannedAt = useRef(-Infinity);
  const autoFit = useRef(false);
  const id = "id" in asset ? `${asset.kind}:${asset.id}` : asset.kind;
  const rig = RIG[light];
  const worldAsset = isWorldAsset(asset);
  const lamp = asset.kind === "lamp";
  const sessionGlb = asset.kind === "session-glb";

  useLayoutEffect(() => {
    handleRef.current = {
      redraw: invalidate,
      png(save) {
        capture.current = save;
        invalidate();
      },
      pick(x, y) {
        if (!root.current) return null;
        const { camera, gl } = get();
        const rect = gl.domElement.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
        ray.setFromCamera(pointer, camera);
        for (const hit of ray.intersectObject(root.current, true)) {
          if (hit.object.type === "Points") continue;
          let visible = true;
          for (let ancestor = hit.object; ancestor; ancestor = ancestor.parent!) {
            if (!ancestor.visible) { visible = false; break; }
            if (ancestor === root.current) break;
          }
          if (!visible) continue;
          if (hit.instanceId !== undefined) return { id: hit.object.uuid, instance: hit.instanceId };
          for (let ancestor = hit.object; ancestor && ancestor !== root.current; ancestor = ancestor.parent!) {
            if (ancestor.name && !ancestor.userData.studioContainer) return { id: ancestor.uuid };
          }
          return { id: hit.object.uuid };
        }
        return null;
      },
      read: (target) => editor.values(target),
      set(target, value) { editor.set(target, value); invalidate(); },
      reset(target) { editor.reset(target); invalidate(); return editor.values(target); },
      focus(target) { focus.current = target ? editor.frame(target) : defaultFocus.current; invalidate(); },
    };
    onReady(true);
    return () => {
      handleRef.current = null;
      onReady(false);
    };
  }, [editor, get, handleRef, invalidate, onReady, pointer, ray]);

  useLayoutEffect(() => {
    focus.current = null;
    defaultFocus.current = null;
    scannedAt.current = -Infinity;
    autoFit.current = true;
    invalidate();
  }, [id, invalidate]);
  useLayoutEffect(() => { scannedAt.current = -Infinity; invalidate(); }, [active, asset, clip, invalidate, light, playing, selection, view]);

  useFrame(({ camera, size }, delta) => {
    if (playing && !worldAsset) {
      const step = Math.min(delta, 0.05);
      frameRef.current = (frameRef.current + step * FRAME_COUNT / CLIP_SECONDS[clip]) % FRAME_COUNT;
      reportAt.current += step;
      if (reportAt.current >= 1 / 24) {
        reportAt.current = 0;
        onFrame(Math.floor(frameRef.current));
      }
    }
    const lift = worldAsset || sessionGlb ? 0 : samplePose(clip, Math.floor(frameRef.current), motion.current);
    const base = worldAsset || lamp || sessionGlb || asset.kind === "character" ? 0 : asset.kind === "crown" ? 0.72 : 0.86;
    if (stage.current) stage.current.position.y = base + lift;
    stroke.current = motion.current.phase;

    const yaw = view.yaw * Math.PI / 180;
    const pitch = view.pitch * Math.PI / 180;
    const chosen = focus.current ?? baseFraming(asset);
    const [x, y, z] = chosen.center;
    const center = y + (focus.current ? 0 : lift * 0.65);
    const perspective = camera as PerspectiveCamera;
    const aspect = Math.max(size.width, 1) / Math.max(size.height, 1);
    const baseDistance = focus.current || worldAsset || lamp
      ? fitDistance(chosen.radius, perspective.fov, aspect)
      : chosen.radius * 2.88 * Math.max(1, 1 / aspect);
    const distance = baseDistance * 100 / view.zoom;
    const horizontal = distance * Math.cos(pitch);
    camera.position.set(x + Math.sin(yaw) * horizontal, center + Math.sin(pitch) * distance, z + Math.cos(yaw) * horizontal);
    camera.lookAt(x, center, z);
    const far = Math.max(65, distance + chosen.radius * 3, worldAsset ? 1500 : 0);
    if (perspective.far !== far) { perspective.far = far; perspective.updateProjectionMatrix(); }
  }, -1);

  // Read the same frame drawn to the viewport, without a permanent preserved drawing buffer.
  useFrame(({ gl, scene, camera }) => {
    const now = performance.now();
    if (root.current && (now - scannedAt.current >= 330 || !playing)) {
      scannedAt.current = now;
      const rows = editor.scan(root.current);
      if (rows) onNodes?.(rows);
      if (autoFit.current && asset.kind !== "region" && (worldAsset || sessionGlb) && rows && rows.length > 1) {
        focus.current = editor.frame({ id: root.current.uuid });
        if (focus.current) { defaultFocus.current = focus.current; autoFit.current = false; invalidate(); }
      }
    }
    editor.apply();
    if (helper.current) {
      if (selection) editor.bounds(selection, outline);
      helper.current.visible = !!selection && !outline.isEmpty() && !capture.current;
    }
    gl.render(scene, camera);
    const save = capture.current;
    if (!save) return;
    capture.current = null;
    try { gl.domElement.toBlob(save, "image/png"); } catch { save(null); }
    invalidate();
  }, 1);

  return (
    <>
      <color attach="background" args={[editorCanvas?.background ?? rig.backdrop]} />
      {!sessionGlb && <fog attach="fog" args={[rig.backdrop, worldAsset ? 130 : lamp ? 18 : 7, worldAsset ? 900 : lamp ? 40 : 16]} />}
      <hemisphereLight args={[rig.sky, rig.ground, rig.hemi]} />
      <directionalLight color={rig.key} intensity={rig.strength} position={[3, 5, 4]} castShadow shadow-normalBias={0.014} />
      <directionalLight color={rig.rim} intensity={light === "night" ? 1.2 : 1.65} position={[-3, 2, -4]} />
      {!worldAsset && !editorCanvas && <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.026, 0]}>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color={rig.floor} roughness={0.96} />
      </mesh>}
      {!worldAsset && !editorCanvas && <gridHelper args={[10, 20, "#83909d", "#52616d"]} position={[0, -0.018, 0]} />}
      {editorCanvas?.grid && <gridHelper args={[50, 100, "#b9c6d1", "#d9dbdd"]} position={[0, -.02, 0]} />}
      <box3Helper ref={helper} args={[outline, "#ffdf87"]} visible={false} />
      <group ref={stage}>
        <group key={id} ref={root} name="Asset root">
          {asset.kind === "character" && <KordiModel motion={motion} appearance={asset.appearance} tailoring={asset.tailoring} glow={rig.glow} />}
          {asset.kind === "crown" && <group scale={2.15}><CrownMesh kind={CROWNS[asset.id]} /></group>}
          {asset.kind === "pet" && <group scale={1.8}><WhaleSculpt stroke={stroke} calf glow={rig.glow} /></group>}
          {asset.kind === "fish" && <StudioFish id={asset.id} motion={motion} swimming={clip === "swim"} />}
          {asset.kind === "lamp" && <LampModel recipe={asset.recipe} light={light} />}
          {asset.kind === "session-glb" && <Suspense fallback={null}><SessionGlb url={asset.url} /></Suspense>}
          {worldAsset && <Suspense fallback={null}><WorldAssetView asset={asset} active={active} catMotion={catMotion} /></Suspense>}
        </group>
      </group>
    </>
  );
}

export const AssetStage = memo(function AssetStage({ unavailable, ...props }: StageProps) {
  return (
    <Canvas
      camera={{ fov: 34, near: 0.05, far: 50 }}
      dpr={[1, 1.5]}
      shadows
      frameloop={props.playing ? "always" : "demand"}
      style={{ touchAction: "none" }}
      fallback={<p className="grid h-full place-content-center px-6 text-center text-white" role="status">{unavailable}</p>}
    >
      <Scene {...props} />
    </Canvas>
  );
});
