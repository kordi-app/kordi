"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { skyAt } from "../../engine/day-night";
import { LAMPS, hash } from "../../engine/island";
import { mergeParts, paint, useBuilt } from "./shared";

const lathe = (points: number[][], segments: number) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

/** Cast iron, brass bands and a fluted verdigris hood in one instanced draw. */
export function lampIronGeometry() {
  const iron = "#243c43", brass = "#e5af56";
  const parts = [
    paint(lathe([[.22, 0], [.22, .075], [.16, .12], [.125, .34], [.08, .42],
      [.056, 2.24], [.086, 2.38], [.175, 2.49], [.23, 2.52], [.23, 2.56], [0, 2.56]], 10), iron),
    paint(lathe([[.32, 3.02], [.30, 3.08], [.17, 3.14], [.082, 3.27], [0, 3.27]], 8), "#28736c"),
    paint(lathe([[.056, 3.22], [.079, 3.3], [.042, 3.37], [0, 3.44]], 8), brass),
  ];
  for (const [y, radius, height] of [[.11, .19, .042], [.38, .116, .06], [1.9, .095, .064],
    [2.365, .11, .065], [2.55, .237, .047], [3.017, .322, .038]]) {
    parts.push(paint(new THREE.CylinderGeometry(radius, radius, height, 10, 1, true).translate(0, y, 0), brass));
  }
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    parts.push(paint(new THREE.BoxGeometry(.035, .48, .035)
      .rotateX(.117).translate(0, 2.78, .221).rotateY(a), iron));
    parts.push(paint(new THREE.BoxGeometry(.019, .027, .32)
      .rotateX(.68).translate(0, 3.15, .177).rotateY(a), brass));
  }
  return mergeParts(parts);
}

/** The lantern glass inside the cage (this part glows at night). */
const lampGlassGeometry = () =>
  lathe(
    [
      [0.1, 2.56],
      [0.18, 2.66],
      [0.185, 2.88],
      [0.13, 3.0],
      [0, 3.0],
    ],
    12,
  );

export function NightLights() {
  const posts = useRef<THREE.InstancedMesh>(null);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const bulbMaterial = useRef<THREE.MeshStandardMaterial>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const poolMaterial = useRef<THREE.MeshBasicMaterial>(null);
  /** the warm circle each lamp throws on the ground at night (a soft radial fade) */
  const poolTexture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => poolTexture.dispose(), [poolTexture]);
  const poolGeometry = useMemo(() => new THREE.CircleGeometry(3, 32).rotateX(-Math.PI / 2), []);
  useEffect(() => () => poolGeometry.dispose(), [poolGeometry]);
  const iron = useBuilt(lampIronGeometry);
  const glass = useBuilt(lampGlassGeometry);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    LAMPS.forEach((lamp, i) => {
      // a slight turn each, so the cages don't all line up
      matrix.makeRotationY(hash(i, 31) * Math.PI).setPosition(lamp.x, 0, lamp.z);
      posts.current?.setMatrixAt(i, matrix);
      bulbs.current?.setMatrixAt(i, matrix);
      pools.current?.setMatrixAt(i, matrix.makeTranslation(lamp.x, 0.04, lamp.z));
    });
    if (pools.current) pools.current.instanceMatrix.needsUpdate = true;
    for (const mesh of [posts.current, bulbs.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);

  const stars = useMemo(() => {
    const COUNT = 600;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const tint = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      // a dome far above and around the island
      const angle = hash(i, 21) * Math.PI * 2;
      const tilt = 0.15 + hash(i, 22) * 1.2;
      positions[i * 3] = Math.cos(angle) * Math.cos(tilt) * 160;
      positions[i * 3 + 1] = 20 + Math.sin(tilt) * 120;
      positions[i * 3 + 2] = Math.sin(angle) * Math.cos(tilt) * 160 - 40;
      // most stars white, some faint, a few warm or blue-white
      const kind = hash(i, 23);
      tint.setHSL(kind < 0.15 ? 0.09 : kind > 0.85 ? 0.6 : 0, kind < 0.15 || kind > 0.85 ? 0.6 : 0, 0.65 + hash(i, 24) * 0.35);
      tint.toArray(colors, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  useEffect(() => () => stars.dispose(), [stars]);
  const starMaterial = useRef<THREE.PointsMaterial>(null);
  const last = useRef(0);

  useFrame(({ clock }) => {
    // the sky changes slowly: a few updates a second is plenty
    if (clock.getElapsedTime() - last.current < 0.25) return;
    last.current = clock.getElapsedTime();
    const { night } = skyAt(Date.now());
    if (bulbMaterial.current) bulbMaterial.current.emissiveIntensity = 0.1 + night * 2.2;
    if (poolMaterial.current) {
      poolMaterial.current.opacity = night * 0.5;
      poolMaterial.current.visible = night > 0.02;
    }
    if (starMaterial.current) {
      starMaterial.current.opacity = night * 0.9;
      starMaterial.current.visible = night > 0.02;
    }
  });

  return (
    <group>
      <instancedMesh ref={posts} args={[iron, undefined, LAMPS.length]} castShadow>
        <meshStandardMaterial vertexColors roughness={0.4} metalness={0.24} />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[glass, undefined, LAMPS.length]}>
        <meshStandardMaterial ref={bulbMaterial} color="#fff4d6" emissive="#ffcf7a" emissiveIntensity={0.1} />
      </instancedMesh>
      <instancedMesh ref={pools} args={[poolGeometry, undefined, LAMPS.length]} renderOrder={1}>
        <meshBasicMaterial
          ref={poolMaterial}
          color="#ffcf7a"
          map={poolTexture}
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </instancedMesh>
      <points geometry={stars}>
        <pointsMaterial ref={starMaterial} vertexColors size={0.9} sizeAttenuation transparent opacity={0} fog={false} depthWrite={false} />
      </points>
    </group>
  );
}
