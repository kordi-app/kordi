"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { streamSection } from "../../engine/island";
import { SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { shadowOpacity, shadowsNear, type FishShadow } from "../../fishing-water";

const shadowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uStream;
  attribute float fishOpacity;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vWaterXZ;
  void main() {
    vUv = uv;
    vFishOpacity = fishOpacity;
    vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
    vec4 world = modelMatrix * instancePosition;
    vWaterXZ = world.xz;
    // Follow the sea surface from water.tsx so crests don't swallow the decal.
    float wave = sin(world.x * 0.18 + uTime * 0.9) * 0.12
               + sin(world.z * 0.23 - uTime * 1.1) * 0.10
               + sin((world.x + world.z) * 0.4 + uTime * 1.7) * 0.04;
    world.y += wave * (1.0 - uStream);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const shadowFragment = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uStream;
  uniform vec3 uInk;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vWaterXZ;

  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.62, 1.12);
    float phase = dot(vWaterXZ, vec2(2.4, 4.1));
    float ripple = sin(phase - uTime * 2.1) * uMotion;
    float tail = smoothstep(0.02, 0.4, -p.y);
    p.x += ripple * 0.014 + tail * sin(uTime * 6.0 + phase) * 0.038 * uMotion;

    float body = length((p - vec2(0.0, 0.11)) / vec2(0.112, 0.28));
    float peduncle = length((p - vec2(0.0, -0.16)) / vec2(0.046, 0.16));
    float finWidth = mix(0.025, 0.110, smoothstep(0.20, 0.40, -p.y));
    float fin = max(abs(p.x) / finWidth, max((p.y + 0.19) / 0.055,
      (-p.y - abs(p.x) * 0.45) / 0.36));
    float edge = min(min(body, peduncle), fin);
    float silhouette = 1.0 - smoothstep(0.64, 1.20, edge);
    float opacity = mix(0.34, 0.46, uStream) * (0.93 + 0.07 * ripple);
    gl_FragColor = vec4(uInk, silhouette * opacity * vFishOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SHADOW_CAP = 80;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
function stayInWater(creek: boolean, from: { x: number; z: number }, to: { x: number; z: number }) {
  if (isFishingWater(creek, to)) return to;
  let lo = 0, hi = 1;
  for (let i = 0; i < 5; i++) {
    const t = (lo + hi) * .5;
    if (isFishingWater(creek, { x: mix(from.x, to.x, t), z: mix(from.z, to.z, t) })) lo = t;
    else hi = t;
  }
  return { x: mix(from.x, to.x, lo), z: mix(from.z, to.z, lo) };
}

type LureCue = { castAt: number; biteAt: number; endAt: number; x: number; z: number; tx: number; tz: number };

export function FishingShadows({ position, stream, fishing }: {
  position: THREE.Vector3;
  stream?: boolean;
  fishing?: RefObject<FishingMotion>;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const cache = useRef<{ x: number; z: number; stream: boolean; shadows: FishShadow[] }>({
    x: Infinity, z: Infinity, stream: false, shadows: [],
  });
  const lastCue = useRef<LureCue | null>(null);
  const releaseAt = useRef(0);
  const reduceMotion = useRef(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reduceMotion.current = query.matches; };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const pose = useRef(new THREE.Object3D());
  const assets = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(.62, 1.12).rotateX(Math.PI / 2);
    const opacity = new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("fishOpacity", opacity);
    const material = new THREE.ShaderMaterial({
      vertexShader: shadowVertex,
      fragmentShader: shadowFragment,
      uniforms: {
        uTime: { value: 0 },
        uMotion: { value: 0 },
        uStream: { value: 0 },
        uInk: { value: new THREE.Color("#164055") },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    return { geometry, material };
  }, []);
  useEffect(() => () => {
    assets.geometry.dispose();
    assets.material.dispose();
  }, [assets]);

  useFrame(({ clock }) => {
    const layer = mesh.current;
    if (!layer) return;
    const creek = stream ?? (Math.abs(position.z) < 26 && Math.abs(position.x - streamSection(position.z).x) < 18);
    if (!creek && seaDistance(position.x, position.z) < -16) {
      layer.count = 0;
      return;
    }
    if (cache.current.stream !== creek || Math.hypot(position.x - cache.current.x, position.z - cache.current.z) > 1.25) {
      cache.current = {
        x: position.x, z: position.z, stream: creek,
        shadows: shadowsNear(position, 16, point => isFishingWater(creek, point)),
      };
    }
    const { shadows } = cache.current;
    const transform = pose.current;
    const now = Date.now(), state = fishing?.current;
    const reduced = state?.reduced ?? reduceMotion.current;
    const time = clock.getElapsedTime();
    const shader = layer.material as THREE.ShaderMaterial;
    shader.uniforms.uTime.value = time;
    shader.uniforms.uMotion.value = reduced ? 0 : 1;
    shader.uniforms.uStream.value = creek ? 1 : 0;
    const y = (creek ? STREAM_LEVEL : SEA.level) + .012;
    if (state?.castAt && state.target && state.lure && lastCue.current?.castAt !== state.castAt) {
      lastCue.current = {
        castAt: state.castAt, biteAt: state.biteAt, endAt: state.endAt,
        x: state.lure.x, z: state.lure.z, tx: state.target.x, tz: state.target.z,
      };
      releaseAt.current = 0;
    }
    const cue = lastCue.current;
    if (cue && !releaseAt.current) {
      if (state?.reelAt) releaseAt.current = state.reelAt;
      else if (!state?.castAt) releaseAt.current = now;
      else if (now >= cue.endAt) releaseAt.current = cue.endAt;
    }
    const leave = releaseAt.current;
    const elapsed = leave ? Math.max(0, now - leave) : 0;
    if (leave && elapsed > 2400) lastCue.current = null;
    const opacity = layer.geometry.getAttribute("fishOpacity") as THREE.InstancedBufferAttribute;
    let count = 0;
    function place(x: number, z: number, heading: number, size: number, alpha: number) {
      const visible = alpha * shadowOpacity(Math.hypot(position.x - x, position.z - z));
      if (visible < .002 || count >= SHADOW_CAP) return;
      transform.position.set(x, y, z);
      transform.rotation.set(0, heading, 0);
      transform.scale.setScalar(size);
      transform.updateMatrix();
      layer!.setMatrixAt(count, transform.matrix);
      opacity.setX(count++, visible);
    }
    for (const fish of shadows) {
      const matched = cue && Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01;
      const approach = cue ? smooth(now, cue.castAt + 700, cue.castAt + 1500) : 0;
      const alpha = !matched ? 1 : leave ? smooth(elapsed, 800, 2400) : 1 - approach;
      const phase = time * (creek ? .54 : .40) + fish.x * .83 + fish.z * .37;
      const radius = reduced ? 0 : (creek ? .43 : .68) * fish.size;
      const along = radius * Math.sin(phase), across = radius * .55 * Math.cos(phase);
      const axis = creek ? 0 : fish.facing;
      const sin = Math.sin(axis), cos = Math.cos(axis);
      const heading = reduced ? fish.facing : axis + Math.atan2(-.55 * Math.sin(phase), Math.cos(phase));
      const x = fish.x + sin * along + cos * across;
      const z = fish.z + cos * along - sin * across;
      const swim = stayInWater(creek, fish, { x, z });
      place(swim.x, swim.z, heading, fish.size, alpha);
    }
    if (cue && (!leave || elapsed < 1150)) {
      const baited = Math.hypot(cue.x - cue.tx, cue.z - cue.tz) < .01;
      const time = leave || now;
      const toward = smooth(time, cue.castAt + 750, Math.max(cue.castAt + 1550, cue.biteAt - 1000));
      const dx = cue.tx - cue.x, dz = cue.tz - cue.z;
      let x = mix(cue.x, cue.tx - dx * .12, toward);
      let z = mix(cue.z, cue.tz - dz * .12, toward);
      let heading = Math.atan2(dx, dz);
      if (baited && !reduced) z -= .5 * (1 - toward);
      if (leave && !reduced) {
        heading += Math.PI * .77;
        const travel = 1.85 * smooth(elapsed, 0, 1150);
        const next = { x: x + Math.sin(heading) * travel, z: z + Math.cos(heading) * travel };
        ({ x, z } = stayInWater(creek, { x, z }, next));
      }
      const fade = smooth(time, cue.castAt + 700, cue.castAt + 1500) * (leave ? 1 - smooth(elapsed, 120, 1150) : 1);
      place(x, z, heading, 1.05, fade);
    }
    layer.count = count;
    layer.instanceMatrix.needsUpdate = true;
    opacity.needsUpdate = true;
  });

  return <instancedMesh name="fish-shadows" ref={mesh} args={[assets.geometry, assets.material, SHADOW_CAP]} frustumCulled={false} renderOrder={4} />;
}
