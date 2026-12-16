"use client";

import { wornRock } from "./worn-rock";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { COURSE_START } from "../engine/course-contract";
import { useWorldMotion } from "./hooks/use-world-motion";
import { hash, mergeParts, paint, useBuilt } from "./island/shared";

function surface(size: number, span: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / span, size / span);
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Inlaid sun on porcelain, or a worn bronze seal on basalt. */
function dial(ctx: CanvasRenderingContext2D, bronze: boolean) {
  ctx.save();
  const rim = bronze ? "#dc9051" : "#dca35e";
  const enamel = bronze ? "#483338" : "#659cce";
  const face = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.15);
  face.addColorStop(0, bronze ? "#62434a" : "#e8f5ff");
  face.addColorStop(1, bronze ? "#392936" : "#fff9e7");
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, 2.12, 0, 2 * Math.PI);
  ctx.fill();
  for (const r of [1.25, 1.35, 1.81, 1.96, 2.08]) {
    ctx.strokeStyle = r === 1.96 ? enamel : rim;
    ctx.lineWidth = r === 1.96 ? .14 : r > 1.8 ? .065 : .025;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 2 * Math.PI);
    ctx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12);
    const long = i % 3 === 0;
    ctx.beginPath();
    ctx.moveTo(-.1, 1.55);
    ctx.lineTo(0, long ? .66 : 1.38);
    ctx.lineTo(.1, 1.55);
    ctx.lineTo(0, long ? 1.82 : 1.7);
    ctx.closePath();
    ctx.fillStyle = long ? rim : enamel;
    ctx.fill();
    ctx.fillStyle = long ? "#ffeaab" : rim;
    ctx.fillRect(-.025, 1.9, .05, .12);
  }
  ctx.restore();
}

export function SkyDais() {
  const map = useBuilt(() => surface(512, 4.2, ctx => dial(ctx, false)));
  return <mesh position={[COURSE_START.x, .004, COURSE_START.z]} rotation-x={-Math.PI / 2}>
    <circleGeometry args={[2.1, 80]} />
    <meshStandardMaterial map={map} roughness={.42} />
  </mesh>;
}

function sunkenCourt() {
  return surface(1536, 36, ctx => {
    ctx.fillStyle = "#261d2b";
    ctx.fillRect(-18, -18, 36, 36);
    for (let j = -15; j < 15; j++) for (let i = -10; i < 10; i++) {
      const x = i * 2 + j % 2, z = j * 1.2, n = hash(i + j * 20, 26);
      const tile = ctx.createLinearGradient(x, z, x + 1, z + 1.2);
      tile.addColorStop(0, n < .5 ? "#745057" : "#654953");
      tile.addColorStop(1, n < .33 ? "#463442" : "#4d3945");
      ctx.beginPath();
      ctx.roundRect(x, z, 1.965, 1.169, .04 + n * .16);
      ctx.fillStyle = tile;
      ctx.fill();
      ctx.strokeStyle = "#d58c6959";
      ctx.lineWidth = .025;
      ctx.stroke();
      ctx.fillStyle = "#ffe0b445";
      ctx.fillRect(x + .16, z + .04, 1.6, .018);
    }
    // Branching fissures are baked into the paving, separate from the moving fire warning.
    function fracture(x: number, z: number, heading: number, seed: number, steps: number) {
      const crack = new Path2D();
      crack.moveTo(x, z);
      for (let i = 0; i < steps; i++) {
        const a = heading + 2.4 * (hash(seed, i + 1) - .5);
        x += Math.cos(a) * .44;
        z += Math.sin(a) * .44;
        crack.lineTo(x, z);
        if (steps > 9 && i % 7 === 4) fracture(x, z, a + 1.3, seed + i, 6);
      }
      for (const [w, c] of [[.58, "#f94f121b"], [.21, "#ff663638"], [.083, "#ff7532"], [.032, "#ffe899"]] as const) {
        ctx.lineWidth = w * (steps > 9 ? 1 : .45);
        ctx.strokeStyle = c;
        ctx.stroke(crack);
      }
    }
    for (let i = 0; i < 11; i++) fracture(-16 + 3 * i, i % 2 ? -9 : 10, i % 2 ? 1.32 : -1.84, i, 18 + i);
    ctx.translate(COURSE_START.x, COURSE_START.z);
    dial(ctx, true);
    ctx.translate(-COURSE_START.x, -COURSE_START.z);
    const edge = ctx.createRadialGradient(0, 0, 12, 0, 0, 18);
    edge.addColorStop(0, "#35253400");
    edge.addColorStop(1, "#352534");
    ctx.fillStyle = edge;
    ctx.fillRect(-18, -18, 36, 36);
  });
}

export function TempleCourt() {
  const map = useBuilt(sunkenCourt);
  return <group rotation-x={-Math.PI / 2}>
    <mesh>
      <circleGeometry args={[18, 80]} />
      <meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={.46} roughness={.82} />
    </mesh>
    <mesh>
      <ringGeometry args={[18, 400, 80]} />
      <meshStandardMaterial color="#352534" emissive="#352534" emissiveIntensity={.46} roughness={.82} />
    </mesh>
  </group>;
}

// Miniature cypress gardens float just beyond the playable bounds.
function gardens() {
  const parts: THREE.BufferGeometry[] = [];
  for (const [x, y, z, size] of [[-13, 1.5, -10, 2.1], [-3, .48, -13, 1.65], [8, 3, -12, 2.3], [16, 8, -7, 2], [-12, 13, -10, 2.8]]) {
    parts.push(paint(new THREE.CylinderGeometry(size, .22, size, 28).translate(x, y - size / 2, z), "#7188b4"));
    parts.push(paint(new THREE.CylinderGeometry(size, size * .94, .15, 28).translate(x, y - .21, z), "#ffd181"));
    parts.push(paint(wornRock(x, 20).scale(size * 1.07, size * .2, size * 1.07).translate(x, y, z), "#9ac985"));
    for (let i = 0; i < 5; i++) {
      const h = size * (.26 + .64 * hash(i, x));
      const tree = new THREE.SphereGeometry(1, 14, 9).scale(.28, h, .28)
        .translate(x + .64 * size * Math.sin(i * 2), y + h, z + Math.cos(i * 2) * .52);
      parts.push(paint(tree, i % 2 ? "#4caa98" : "#77be98"));
    }
  }
  return mergeParts(parts);
}

export function SkyGardens() {
  const islands = useBuilt(gardens);
  return <mesh geometry={islands}><meshStandardMaterial vertexColors /></mesh>;
}

export function AirMotes({ embers = false }: { embers?: boolean }) {
  const reduced = useWorldMotion();
  const group = useRef<THREE.Points>(null);
  const motes = useBuilt(() => {
    const vertices = Array.from({ length: 440 }, (_, i) =>
      new THREE.Vector3(hash(i, 3) * 36 - 18, hash(i, 9) * 26, hash(i, 19) * 16 - 12));
    return new THREE.BufferGeometry().setFromPoints(vertices);
  });
  useFrame(({ clock }) => {
    if (!group.current || reduced.matches) return;
    const t = clock.elapsedTime;
    group.current.position.set(Math.sin(t * .34) * .72, Math.sin(t * .55) * .35, 0);
  });
  return <points ref={group} geometry={motes}>
    <pointsMaterial color={embers ? "#ffac49" : "#fff4b6"} size={embers ? .053 : .067}
      transparent opacity={.86} depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>;
}
