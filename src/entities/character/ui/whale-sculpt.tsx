import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";
import { makeWhaleSkin } from "./whale-skin";

// Cross sections from the flukes to the jaw: z, half breadth, half depth, centre height.
const sections = [
  [-3.55, 0, 0, 0.19], [-3.40, 0.18, 0.12, 0.19], [-2.96, 0.19, 0.20, 0.18],
  [-2.28, 0.30, 0.34, 0.13], [-1.49, 0.63, 0.57, 0.07], [-0.60, 1.00, 0.86, 0],
  [0.27, 1.24, 1.00, -0.02], [1.08, 1.27, 1.01, -0.01], [1.76, 1.14, 0.86, -0.04],
  [2.25, 0.83, 0.56, -0.09], [2.53, 0.40, 0.26, -0.12], [2.60, 0, 0, -0.13],
];
const plan = new THREE.SplineCurve(sections.map(([z, width]) => new THREE.Vector2(z, width)));
const elevation = new THREE.SplineCurve(sections.map(([, , depth, y]) => new THREE.Vector2(depth, y)));
const TAU = 2 * Math.PI;

function buildWhale(calf: boolean) {
  const width = new THREE.Vector2();
  const height = new THREE.Vector2();
  const body = new ParametricGeometry((u, v, p) => {
    plan.getPoint(v, width);
    elevation.getPoint(v, height);
    const side = Math.sin(u * TAU);
    const up = -Math.cos(u * TAU);
    const dorsal = Math.exp(-(((v - 0.36) / 0.055) ** 2)) * Math.max(0, up) ** 32;
    p.set(side * width.y, height.y + up * height.x + dorsal * 0.32, width.x - dorsal * 0.23);
  }, calf ? 24 : 48, calf ? 27 : 55);

  // One span across both flukes. The trailing edge cuts forwards at the centre notch.
  const flukes = new ParametricGeometry((u, v, p) => {
    const x = 2 * v - 1;
    const span = Math.abs(x);
    const taper = Math.sqrt(1 - x * x);
    const leading = -2.91 - 0.95 * span ** 1.6;
    const trailing = -3.67 + 0.28 * Math.exp(-span * 10) - 0.19 * span;
    const chord = (leading - trailing) * 0.5;
    p.set(x * 1.48, 0.18 + 0.23 * x * x - Math.cos(TAU * u) * 0.122 * taper,
      (leading + trailing) * 0.5 - Math.sin(TAU * u) * chord);
  }, calf ? 10 : 16, calf ? 20 : 36);

  for (const geometry of [body, flukes]) {
    // Bend the stock and flukes together. A second set of normals lets the light
    // travel along the back through the beat, without rebuilding it each frame.
    const positions = geometry.getAttribute("position").clone();
    const normals = geometry.getAttribute("normal").clone();
    const normal = new THREE.Vector3();
    for (let i = 0; i < positions.count; i++) {
      const bend = Math.max(0, (-positions.getZ(i) - 0.85) / 3);
      positions.setY(i, positions.getY(i) + 0.78 * bend * bend);
      normal.fromBufferAttribute(normals, i);
      normal.z += 0.52 * bend * normal.y;
      normal.normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    geometry.morphAttributes.position = [positions];
    geometry.morphAttributes.normal = [normals];
  }

  // The shoulder end is buried in the body. A swept leading edge gives the tip a long taper.
  const fin = new ParametricGeometry((u, v, p) => {
    const rounded = Math.sqrt(1 - v);
    const chord = (0.30 + 0.32 * Math.sin(v * Math.PI)) * rounded;
    p.set(1.34 * v, -0.47 * Math.sin(v * Math.PI * 0.74) - Math.cos(TAU * u) * 0.15 * rounded,
      -0.94 * v ** 1.3 - Math.sin(TAU * u) * chord);
  }, calf ? 10 : 16, calf ? 12 : 24);

  for (const geometry of [fin, flukes]) {
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      const span = uv.getY(i);
      const tip = geometry === fin ? span : Math.abs(2 * span - 1);
      const upper = (1 - Math.cos(TAU * uv.getX(i))) / 2;
      // Reuse the unmarked skin near the stock, with a pale rim at the fin tips.
      uv.setXY(i, 0.045 + upper * (0.35 - 0.12 * tip ** 3), 0.075);
    }
  }
  return { body, fin, flukes };
}

let adultShape: ReturnType<typeof buildWhale> | undefined;
let calfShape: ReturnType<typeof buildWhale> | undefined;
let skinMap: THREE.Texture | undefined;

/** Both whales share the same markings. The calf has a shorter body and a lower-detail silhouette. */
export function WhaleSculpt({ stroke, calf = false, glow = 0.7 }: {
  stroke: RefObject<number>;
  calf?: boolean;
  glow?: number | RefObject<number>;
}) {
  const shape = useMemo(() => calf ? (calfShape ??= buildWhale(true)) : (adultShape ??= buildWhale(false)), [calf]);
  const map = useMemo(() => (skinMap ??= makeWhaleSkin()), []);
  const body = useRef<THREE.Mesh>(null);
  const flukes = useRef<THREE.Mesh>(null);
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const skin = useMemo(() => new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: "white", roughness: 0.64,
  }), [map]);
  useEffect(() => () => skin.dispose(), [skin]);

  useFrame(() => {
    const beat = Math.sin(stroke.current);
    if (body.current?.morphTargetInfluences) body.current.morphTargetInfluences[0] = beat;
    if (flukes.current?.morphTargetInfluences) flukes.current.morphTargetInfluences[0] = beat;
    const lift = -0.08 + Math.sin(stroke.current - 0.85) * 0.19;
    if (left.current) left.current.rotation.z = lift;
    if (right.current) right.current.rotation.z = -lift;
    const dark = typeof glow === "number" ? glow : glow.current;
    skin.emissiveIntensity = 0.22 + dark * 0.55;
  });
  return (
    <group scale={calf ? [0.27, 0.26, 0.17] : 1}>
      <mesh ref={body} args={[shape.body, skin]} castShadow={calf} />
      <mesh ref={flukes} args={[shape.flukes, skin]} />
      <mesh ref={left} geometry={shape.fin} material={skin} position={[0.88, -0.31, 0.61]} />
      <mesh ref={right} geometry={shape.fin} material={skin} position={[-0.88, -0.31, 0.61]} scale={[-1, 1, 1]} />
    </group>
  );
}
