"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { streamSection } from "../../engine/island";
import { SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { shadowOpacity, shadowsNear, type FishShadow } from "../../fishing-water";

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
    const shape = new THREE.Shape();
    shape.moveTo(0, .42);
    shape.bezierCurveTo(.19, .33, .18, .06, .055, -.19);
    shape.lineTo(.15, -.37);
    shape.lineTo(0, -.29);
    shape.lineTo(-.15, -.37);
    shape.lineTo(-.055, -.19);
    shape.bezierCurveTo(-.18, .06, -.19, .33, 0, .42);
    const geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
    const opacity = new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("fishOpacity", opacity);
    const material = new THREE.MeshBasicMaterial({
      color: "#163643", transparent: true, opacity: .7, depthWrite: false, side: THREE.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = "attribute float fishOpacity; varying float vFishOpacity;\n"
        + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFishOpacity = fishOpacity;");
      shader.fragmentShader = "varying float vFishOpacity;\n"
        + shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vFishOpacity;");
    };
    material.customProgramCacheKey = () => "hall-fish-opacity";
    return { geometry, material };
  }, []);
  useEffect(() => () => {
    assets.geometry.dispose();
    assets.material.dispose();
  }, [assets]);

  useFrame(() => {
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
    const y = (creek ? STREAM_LEVEL : SEA.level) + .035;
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
      const phase = now * (.0013 + fish.size * .00045) + fish.x * 2.1 + fish.z;
      const glide = reduced ? 0 : Math.sin(phase) * (.24 + fish.size * .21);
      const drift = reduced ? 0 : Math.sin(phase * .71 + 1.4) * .16;
      const heading = fish.facing + (reduced ? 0 : Math.cos(phase) * .22);
      const x = fish.x + Math.sin(heading) * glide + Math.cos(heading) * drift;
      const z = fish.z + Math.cos(heading) * glide - Math.sin(heading) * drift;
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
