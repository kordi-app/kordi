"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Box3, Box3Helper, MathUtils, Sphere, Vector3, type Group, type Object3D, type PerspectiveCamera } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { partGeometry, partMaterial, radians, setPropTransform } from "./prop-model";
import { normalizePropAxis, type PropNode, type PropPart } from "./prop-recipe";
import { fitDistance, type Transform, type XYZ } from "./scene-editor";

export type GizmoMode = "translate" | "rotate" | "scale";
type ViewportProps = {
  nodes: PropNode[];
  selection: number[];
  mode: GizmoMode;
  fitRequest: number;
  snap: boolean;
  onPick: (id: number, extend: boolean) => void;
  onTransform: (id: number, transform: Transform) => void;
  label: string;
  unavailable: string;
};

function PartMesh({ part }: { part: PropPart }) {
  const geometry = useMemo(() => partGeometry(part.shape), [part.shape]);
  const material = useMemo(() => partMaterial({ color: part.color, finish: part.finish }), [part.color, part.finish]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow dispose={null} />;
}

function Part({ node, onPick }: { node: PropNode; onPick: ViewportProps["onPick"] }) {
  return <group name={node.label} position={node.transform.position} rotation={radians(node.transform.rotation)} scale={node.transform.scale}
    userData={{ propNodeId: node.id }} onClick={(event) => {
      event.stopPropagation();
      onPick(node.id, event.shiftKey || event.ctrlKey || event.metaKey);
    }}>
    {node.kind === "part" ? <PartMesh part={node} /> : node.children.map((child) => <Part key={child.id} node={child} onPick={onPick} />)}
  </group>;
}

function targetOf(root: Group | null, id: number): Group | null {
  let target: Object3D | null = null;
  root?.traverse((node) => {
    if (node.userData.propNodeId === id) target = node;
  });
  return target;
}

function readTransform(target: Object3D): Transform {
  return {
    position: target.position.toArray().map((n) => normalizePropAxis("position", n)) as XYZ,
    rotation: [target.rotation.x, target.rotation.y, target.rotation.z].map((n) => normalizePropAxis("rotation", MathUtils.radToDeg(n))) as XYZ,
    scale: target.scale.toArray().map((n) => normalizePropAxis("scale", n)) as XYZ,
  };
}

function EditorScene({ nodes, selection, mode, fitRequest, snap, onPick, onTransform }: ViewportProps) {
  const root = useRef<Group>(null);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const scene = useThree((state) => state.scene);
  const dom = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const orbit = useRef<OrbitControls | null>(null);
  const gizmo = useRef<TransformControls | null>(null);
  const onChange = useRef(onTransform);
  const lastFit = useRef(0);
  const box = useMemo(() => new Box3(), []);
  const partBox = useMemo(() => new Box3(), []);
  const helper = useRef<Box3Helper>(null);

  useLayoutEffect(() => { onChange.current = onTransform; }, [onTransform]);

  useLayoutEffect(() => {
    const cameraControls = new OrbitControls(camera, dom);
    cameraControls.target.set(0, .48, 0);
    cameraControls.minDistance = .55;
    cameraControls.maxDistance = 160;
    cameraControls.maxPolarAngle = Math.PI * .485;
    cameraControls.enableDamping = true;
    cameraControls.update();
    const redraw = () => invalidate();
    cameraControls.addEventListener("change", redraw);
    orbit.current = cameraControls;

    const tool = new TransformControls(camera, dom);
    const visual = tool.getHelper();
    visual.name = "Prop transform gizmo";
    scene.add(visual);
    gizmo.current = tool;

    const toggleOrbit = (event: { value: unknown }) => { cameraControls.enabled = !event.value; };
    const commit = () => {
      const obj = tool.object;
      if (!obj) return;
      const transform = readTransform(obj);
      setPropTransform(obj as Group, transform);
      onChange.current(obj.userData.propNodeId, transform);
    };
    tool.addEventListener("change", redraw);
    tool.addEventListener("dragging-changed", toggleOrbit);
    tool.addEventListener("mouseUp", commit);
    return () => {
      cameraControls.removeEventListener("change", redraw);
      cameraControls.dispose();
      tool.removeEventListener("change", redraw);
      tool.removeEventListener("dragging-changed", toggleOrbit);
      tool.removeEventListener("mouseUp", commit);
      tool.detach();
      tool.dispose();
      scene.remove(visual);
      orbit.current = null;
      gizmo.current = null;
    };
  }, [camera, dom, invalidate, scene]);

  useLayoutEffect(() => {
    const tool = gizmo.current;
    if (!tool) return;
    const selected = selection.length === 1 ? targetOf(root.current, selection[0]) : null;
    if (selected) {
      if (tool.object !== selected) tool.attach(selected);
    } else if (tool.object) {
      tool.detach();
    }
    tool.setMode(mode);
    tool.setSpace(mode === "scale" || selected?.parent !== root.current ? "local" : "world");
    tool.setSize(.86);
    tool.setTranslationSnap(snap ? .1 : null);
    tool.setRotationSnap(snap ? MathUtils.degToRad(15) : null);
    tool.setScaleSnap(snap ? .1 : null);
    invalidate();
  }, [mode, nodes, selection, snap, invalidate]);

  useLayoutEffect(() => {
    if (fitRequest === lastFit.current || !orbit.current || !root.current) return;
    lastFit.current = fitRequest;
    const focus = new Box3();
    for (const id of selection) {
      const object = targetOf(root.current, id);
      if (object) focus.expandByObject(object);
    }
    if (focus.isEmpty()) focus.setFromObject(root.current);
    const extent = focus.isEmpty() ? new Sphere(new Vector3(0, .48, 0), .85) : focus.getBoundingSphere(new Sphere());
    const direction = camera.position.clone().sub(orbit.current.target).normalize();
    const radius = Math.max(.4, extent.radius);
    camera.position.copy(extent.center).addScaledVector(direction, fitDistance(radius, camera.fov, camera.aspect));
    orbit.current.target.copy(extent.center);
    orbit.current.update();
    invalidate();
  }, [camera, fitRequest, invalidate, nodes, selection]);

  useFrame(() => {
    if (orbit.current?.enabled) orbit.current.update();
    if (!helper.current) return;
    box.makeEmpty();
    for (const id of selection) {
      const selected = targetOf(root.current, id);
      if (selected) box.union(partBox.setFromObject(selected));
    }
    helper.current.visible = !box.isEmpty();
  });

  return <>
    <color attach="background" args={["#303944"]} />
    <fog attach="fog" args={["#303944", 24, 140]} />
    <hemisphereLight color="#f9fbff" groundColor="#8390a0" intensity={1.85} />
    <directionalLight position={[5, 8, 4]} intensity={2.12} color="#fff0d9" castShadow shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-normalBias={.027} />
    <directionalLight position={[-4, 3, -4]} intensity={.95} color="#b8d7ff" />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0,-.017,0]} receiveShadow>
      <planeGeometry args={[220, 220]} />
      <meshStandardMaterial color="#4b545d" roughness={.97} />
    </mesh>
    <gridHelper args={[24, 24, "#8b9cab", "#677380"]} position={[0, -.013, 0]} />
    <box3Helper ref={helper} args={[box, "#ffd897"]} visible={false} />
    <group ref={root} name="Prop parts">
      {nodes.map((node) => <Part key={node.id} node={node} onPick={(id, extend) => {
        if (!gizmo.current?.dragging && !gizmo.current?.axis) onPick(id, extend);
      }} />)}
    </group>
  </>;
}

export function PropViewport(props: ViewportProps) {
  return <div role="img" aria-label={props.label} className="h-[clamp(18rem,53dvh,40rem)] touch-none">
    <Canvas camera={{ position: [2.9, 2.1, 4], fov: 36, near: .05, far: 300 }} shadows dpr={[1,1.5]} frameloop="demand"
      style={{ touchAction: "none" }} fallback={<p className="grid h-full place-content-center px-6 text-center text-white" role="status">{props.unavailable}</p>}>
      <EditorScene {...props} />
    </Canvas>
  </div>;
}
