"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RELAY_PAD, RELAY_STAIRS, RELAYS, neonRelayRun } from "../engine/neon-relay";
import { mergeParts, paint, useBuilt } from "./island/shared";

const STEEL = "#526377";
const IRON = "#263440";
const BRASS = "#c8794c";
type Point = [number, number, number];

function chassis() {
  const parts: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tint: string) =>
    parts.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), tint));
  const tube = (a: Point, b: Point, radius: number, tint: string) => {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const geo = new THREE.CylinderGeometry(radius, radius, axis.length(), 7);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis.normalize()));
    const mid = start.lerp(end, 0.5);
    parts.push(paint(geo.translate(mid.x, mid.y, mid.z), tint));
  };

  for (const { x, z, w, d, top } of RELAY_STAIRS) {
    box(x, top / 2, z, w, top, d, IRON);
    box(x, top - 0.032, z, w, 0.064, d, STEEL);
    box(x, top + 0.008, z + d / 2 - 0.075, w - 0.10, 0.013, 0.075, "#e6ac67");
    for (const dx of [-0.90, 0.90]) box(x + dx, top + 0.01, z, 0.14, 0.012, 0.47, "#95a6ae");
  }

  for (const { station, roof: { x, z, w, d, top }, pad, mast, color } of RELAYS) {
    // Three repurposed rooftop equipment cabinets, with recessed louvres on the front and left.
    box(x, top / 2, z, w - 0.09, top, d - 0.09, "#354453");
    box(x, 0.11, z, w, 0.22, d, IRON);
    box(x, top - 0.10, z, w + 0.03, 0.20, d + 0.03, STEEL);
    box(x, top - 0.19, z + d / 2, w - 0.12, 0.055, 0.04, BRASS);
    box(x, top * 0.47, z + d / 2 - 0.015, w * 0.69, top * 0.40, 0.05, "#162830");
    for (let i = 0; i < 4; i++) {
      box(x, top * (0.32 + 0.09 * i), z + d / 2 + 0.028, w * 0.65, 0.055, 0.075, "#708589");
    }
    for (let i = -1; i <= 1; i++) box(x - w / 2 + 0.012, top * 0.47, z + 0.55 * i, 0.04, top * 0.56, 0.13, "#7b645b");

    // The steel tuning plate has a luminous surround, a stepped centre and a station number in bars.
    const disc = new THREE.CylinderGeometry(RELAY_PAD.r, RELAY_PAD.r + 0.035, RELAY_PAD.h, 32);
    parts.push(paint(disc.translate(pad.x, top + RELAY_PAD.h / 2, pad.z), IRON));
    for (let i = 0; i < station; i++) box(pad.x + (i - (station - 1) / 2) * 0.13, top + RELAY_PAD.h + 0.013, pad.z, 0.072, 0.024, 0.31, "#e7e6ce");

    // A tripod, tapering lattice and the horizontal elements of a Yagi radio aerial.
    const { x: mx, z: mz, h } = mast;
    const midY = top + h * 0.58;
    const headY = top + h - 0.15;
    const feet: Point[] = [[mx - 0.2, top, mz + 0.15], [mx + 0.2, top, mz + 0.15], [mx, top, mz - 0.2]];
    for (const foot of feet) tube(foot, [mx, midY, mz], 0.048, BRASS);
    tube([mx, top, mz], [mx, top + h, mz], 0.048, STEEL);
    tube([mx - 0.43, headY - 0.06, mz], [mx + 0.43, headY + 0.06, mz], 0.04, "#d3bf9a");
    for (let i = -1; i <= 1; i++) {
      const arm = 0.35 - i * 0.07;
      tube([mx + 0.29 * i, headY + i * 0.04, mz - arm], [mx + 0.29 * i, headY + i * 0.04, mz + arm], 0.027, color);
    }
  }
  // A shielded aerial line dips between masts, clear of the playable centres.
  for (let i = 1; i < RELAYS.length; i++) {
    const a = RELAYS[i - 1], b = RELAYS[i];
    const from = new THREE.Vector3(a.mast.x, a.roof.top + a.mast.h * 0.80, a.mast.z);
    const to = new THREE.Vector3(b.mast.x, b.roof.top + b.mast.h * 0.80, b.mast.z);
    const middle = from.clone().lerp(to, 0.5);
    middle.y -= 0.40;
    parts.push(paint(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, middle, to), 12, 0.018, 5, false), "#1d2635"));
  }
  return mergeParts(parts)!;
}

function broadcastSign() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 136;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#14222d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#edb567";
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  ctx.font = "bold 65px sans-serif";
  ctx.fillStyle = "#ffe3a3";
  ctx.fillText("PIRATE FM", 22, 91);
  ctx.fillStyle = "#ff7994";
  for (let i = 0; i < 5; i++) ctx.fillRect(403 + i * 16, 91 - (i + 1) * 10, 10, (i + 1) * 10);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function StationLights({ relay }: { relay: typeof RELAYS[number] }) {
  const beacon = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const color = useBuilt(() => new THREE.MeshBasicMaterial({ color: relay.color, toneMapped: false }));
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const { tuned, broadcastAt } = neonRelayRun;
    const active = relay.station === tuned + 1;
    const strength = active ? 0.77 + 0.23 * Math.sin(4 * t) : relay.station <= tuned ? 0.67 : 0.19;
    color.color.set(relay.color).multiplyScalar(strength);
    if (beacon.current) beacon.current.scale.setScalar(active ? 1.08 + 0.16 * Math.sin(4 * t) : 0.86);
    if (ring.current) {
      const elapsed = t - broadcastAt - (3 - relay.station) * 0.24;
      ring.current.visible = elapsed >= 0 && elapsed < 4.8;
      if (ring.current.visible) {
        const phase = (elapsed % 1.2) / 1.2;
        ring.current.scale.setScalar(0.15 + 1.85 * phase);
        (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.80 * (1 - phase);
      }
    }
  });
  return (
    <group>
      <mesh position={[relay.pad.x, relay.roof.top + RELAY_PAD.h + 0.015, relay.pad.z]} rotation={[-Math.PI / 2, 0, 0]} material={color}>
        <ringGeometry args={[0.50, 0.61, 40]} />
      </mesh>
      <mesh ref={beacon} position={[relay.mast.x, relay.roof.top + relay.mast.h, relay.mast.z]} material={color}>
        <sphereGeometry args={[0.106, 10, 8]} />
      </mesh>
      <mesh ref={ring} visible={false} position={[relay.mast.x, relay.roof.top + relay.mast.h, relay.mast.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.92, 1, 40]} />
        <meshBasicMaterial color={relay.color} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

export function NeonRelay() {
  const steelwork = useBuilt(chassis);
  const sign = useBuilt(broadcastSign);
  const { roof } = RELAYS[2];
  return (
    <group name="Pirate FM relay">
      <mesh geometry={steelwork} castShadow receiveShadow>
        <meshStandardMaterial vertexColors metalness={0.23} roughness={0.57} />
      </mesh>
      <mesh position={[roof.x - 0.28, roof.top * 0.54, roof.z + roof.d / 2 + 0.085]}>
        <planeGeometry args={[2.65, 0.70]} /><meshBasicMaterial map={sign} toneMapped={false} />
      </mesh>
      {RELAYS.map(relay => <StationLights key={relay.station} relay={relay} />)}
    </group>
  );
}
