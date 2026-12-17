"use client";

import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { markModel } from "@/shared/lib/model-source";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { NEON_STOPS, type NeonLandmark } from "../engine/neon-stops";
import { mergeParts, paint, useBuilt } from "./island/shared";
import { useWorldModelUrl } from "./world-model-url";

/** Sculpted fixtures share just a painted shell and a luminous inlay across the street. */
function streetProps() {
  const enamel: THREE.BufferGeometry[] = [],
    lamps: THREE.BufferGeometry[] = [];
  let anchor: { x: number; z: number } = NEON_STOPS.neonArcade;
  const add = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, glow: boolean) =>
    (glow ? lamps : enamel).push(paint(g.translate(anchor.x + x, y, anchor.z + z), color));
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    glow = false,
    tilt = 0,
  ) {
    const radius = Math.min(w, h, d, 0.45) * 0.16;
    add(new RoundedBoxGeometry(w, h, d, 2, radius).rotateX(tilt), color, x, y, z, glow);
  }
  function disc(
    x: number,
    y: number,
    z: number,
    r: number,
    depth: number,
    color: string,
    upright = false,
    glow = false,
  ) {
    const geometry = new THREE.CylinderGeometry(r, r, depth, 18);
    if (upright) geometry.rotateX(Math.PI / 2);
    add(geometry, color, x, y, z, glow);
  }

  // CRT rhythm cabinet. The recessed glass faces the player approaching from the avenue.
  box(0, 0.1, 0, 1.4, 0.2, 1.16, "#182032");
  box(0, 0.73, -0.02, 1.15, 1.29, 0.94, "#46607d");
  for (const x of [-0.61, 0.61]) {
    box(x, 1.46, -0.04, 0.12, 2.62, 1.06, "#674771");
    box(x, 1.52, 0.5, 0.06, 2.4, 0.04, "#ff71b9", true);
  }
  box(0, 1.85, 0.04, 1.17, 0.98, 0.51, "#111827", false, -0.13);
  box(0, 1.85, 0.33, 1.01, 0.74, 0.05, "#24475d", true, -0.13);
  for (let i = 0; i < 9; i++) {
    const h = 0.08 + 0.31 * (0.5 + 0.5 * Math.sin(i * 1.9));
    box(-0.39 + i * 0.096, 1.61 + h / 2, 0.402, 0.055, h, 0.018, i < 5 ? "#59efe0" : "#ff9bbd", true);
  }
  box(0, 2.53, 0.14, 1.45, 0.36, 1.08, "#313c59");
  box(0, 2.53, 0.688, 1.23, 0.15, 0.025, "#ffc777", true);
  box(0, 1.21, 0.38, 1.34, 0.2, 0.72, "#54627b", false, 0.09);
  ["#61eced", "#ffcd70", "#f787b7", "#a9a2fe"].forEach((color, i) =>
    disc(-0.39 + 0.26 * i, 1.335, 0.47, 0.081, 0.044, color, false, true),
  );
  box(0.28, 0.72, 0.47, 0.17, 0.28, 0.07, "#203246");
  box(0.28, 0.77, 0.511, 0.09, 0.018, 0.02, "#edb977", true);

  // A compact light motorcycle at the courier depot, with a pannier for the delivery tapes.
  anchor = NEON_STOPS.neonDispatch;
  for (const x of [-0.7, 0.68]) {
    disc(x, 0.36, 0, 0.36, 0.28, "#22243b", true);
    disc(x, 0.36, 0.145, 0.22, 0.02, "#9babb5", true);
    disc(x, 0.36, 0.163, 0.11, 0.022, "#5bdacf", true, true);
  }
  box(0, 0.54, 0, 1.49, 0.28, 0.32, "#328b88");
  box(0.12, 0.76, 0, 0.81, 0.44, 0.48, "#52bbae");
  box(-0.31, 0.94, 0, 0.66, 0.16, 0.52, "#293147");
  box(-0.77, 0.89, 0, 0.51, 0.53, 0.6, "#f2a866");
  box(-0.77, 0.99, 0.307, 0.46, 0.07, 0.016, "#fff2bd", true);
  box(0.66, 0.82, 0, 0.12, 0.9, 0.22, "#8babb4");
  box(0.63, 1.25, 0, 0.18, 0.09, 0.74, "#30324b");
  box(0.79, 1.12, 0, 0.16, 0.21, 0.31, "#ffe2a3", true);

  // Street-side handoff points each have a silhouette readable at game-camera distance.
  const drop = (stop: NeonLandmark, color: string) => {
    anchor = NEON_STOPS[stop];
    box(0, 0.09, 0, 1.18, 0.18, 0.92, "#283242");
    box(0, 0.46, 0, 1.02, 0.63, 0.77, color);
    box(0, 0.76, 0, 1.13, 0.12, 0.86, "#c2b5ac");
    box(0, 0.48, 0.393, 0.64, 0.07, 0.025, "#f9d798", true);
  };
  drop("neonNoodles", "#984e45");
  add(new THREE.CylinderGeometry(0.36, 0.18, 0.23, 24), "#f6d8ac", 0, 0.94, 0, false);
  disc(0, 1.06, 0, 0.29, 0.026, "#df965a");
  for (const x of [0.06, 0.16]) box(x, 1.25, -0.03, 0.032, 0.45, 0.035, "#ead29b", false, -0.45);
  drop("neonRecords", "#53758a");
  for (let i = 0; i < 4; i++) {
    const z = -0.26 + i * 0.165;
    box(0, 1, z, 0.81, 0.62, 0.052, ["#bb617e", "#e5b26f", "#72b9b0", "#7177a6"][i], false, -0.09);
  }
  disc(0, 1.05, 0.28, 0.23, 0.024, "#283044", true);
  disc(0, 1.05, 0.3, 0.069, 0.024, "#f6b473", true);
  drop("neonPier", "#617b87");
  for (const x of [-0.34, 0.34]) box(x, 0.97, 0, 0.12, 0.36, 0.48, "#40596e");
  box(0, 1.19, 0, 0.85, 0.1, 0.5, "#f1a664");
  return { shell: mergeParts(enamel), lights: mergeParts(lamps) };
}

function ProceduralStreetProps() {
  const props = useBuilt(() => {
    const geometries = streetProps();
    return {
      ...geometries,
      dispose() {
        geometries.shell.dispose();
        geometries.lights.dispose();
      },
    };
  });
  return (
    <>
      <mesh geometry={props.shell} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.53} metalness={0.16} />
      </mesh>
      <mesh geometry={props.lights}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
    </>
  );
}

const PROP_IDS = ["neonDispatch", "neonArcade", "neonNoodles", "neonRecords", "neonPier"] as const;

function BlenderStreetProps() {
  const url = useWorldModelUrl("neon-street.glb");
  const { scene } = useLoader(GLTFLoader, url);
  const props = useMemo(() => PROP_IDS.map((id) => {
    const source = scene.getObjectByName(id);
    if (!source) throw new Error(`Missing neon street model: ${id}`);
    const model = source.clone();
    model.position.set(NEON_STOPS[id].x, 0, NEON_STOPS[id].z);
    model.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        markModel(object.geometry, "models/neon-street.glb");
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return model;
  }), [scene]);
  return props.map((model) => <primitive key={model.name} object={model} dispose={null} />);
}

class StreetLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <ProceduralStreetProps /> : this.props.children; }
}

export function NeonStreetProps() {
  return (
    <StreetLoadBoundary>
      <Suspense fallback={<ProceduralStreetProps />}><BlenderStreetProps /></Suspense>
    </StreetLoadBoundary>
  );
}
