"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { streamSection } from "../../engine/island";
import { SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { lerpAngle } from "../../engine/physics";
import { oceanShadowPose, SHADOW_CACHE_RADIUS, SHADOW_CACHE_UPDATE, SHADOW_PROFILES, SWIM_STYLE, schoolTime, shadowCooldownOpacity, shadowOpacity, shadowReleaseOpacity, shadowSpecies, shadowsNear, shadowSwimStyle, type FishShadow, type ShadowProfile } from "../../fishing-water";
import type { FishingLedger, FishingSite } from "../../lib/neon-fishing";
import { SEA_GRID_HEIGHT_GLSL, SEA_SURFACE_GLSL } from "../island/sea-surface";
import { excludeFromWaterReflection } from "../island/water-reflection";

const shadowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uStream;
  attribute float fishOpacity;
  attribute float fishForm;
  attribute float fishSwim;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying vec2 vWaterXZ;
  ${SEA_SURFACE_GLSL}
  ${SEA_GRID_HEIGHT_GLSL}
  void main() {
    vUv = uv;
    vFishOpacity = fishOpacity;
    vForm = fishForm;
    vSwim = fishSwim;
    vSwimPhase = dot(instanceMatrix[3].xz, vec2(0.55, 0.83));
    vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
    vec4 world = modelMatrix * instancePosition;
    vWaterXZ = world.xz;
    // Follow the ocean grid itself so the sea can't intermittently cover the decal.
    if (uStream < 0.5) world.y += seaMeshHeight(world.xz, uTime);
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
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying vec2 vWaterXZ;

  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.62, 1.12);
    float phase = dot(vWaterXZ, vec2(2.4, 4.1));
    float ripple = sin(phase - uTime * 2.1) * uMotion;
    float tail = smoothstep(-0.09, 0.43, -p.y);
    float style = floor(vSwim + 0.5);
    float beat = vSwimPhase + uTime * 5.6;
    float amplitude = 0.044;
    p.x += ripple * 0.012;
    if (style == ${SWIM_STYLE.dart}.0) {
      beat = vSwimPhase + uTime * 10.5;
      // Tiny fish paddle in short spurts rather than beating in sync.
      amplitude = mix(0.022, 0.074, pow(0.5 + 0.5 * sin(uTime * 2.8 + vSwimPhase), 2.0));
    } else if (style == ${SWIM_STYLE.sweep}.0) {
      beat = vSwimPhase + uTime * 3.3;
      amplitude = 0.075;
    } else if (style == ${SWIM_STYLE.surge}.0) {
      beat = vSwimPhase + uTime * 7.5;
      amplitude = mix(0.025, 0.061, pow(0.5 + 0.5 * cos(uTime * 1.9 + vSwimPhase), 2.0));
    } else if (style == ${SWIM_STYLE.hover}.0) {
      beat = vSwimPhase + uTime * 3.8;
      amplitude = 0.024;
    }
    if (style == ${SWIM_STYLE.slither}.0) {
      // A wave runs along the entire eel, building from head to tail.
      float spine = smoothstep(-0.32, 0.35, -p.y);
      p.x += sin(vSwimPhase + uTime * 4.5 + p.y * 15.0) * mix(0.017, 0.074, spine) * uMotion;
    } else if (style == ${SWIM_STYLE.ray}.0) {
      // Rays flap their wings in waves and steer with a much softer tail motion.
      float wing = smoothstep(0.04, 0.29, abs(p.x));
      float flap = sin(vSwimPhase + uTime * 3.5 - abs(p.x) * 8.0);
      p.y += flap * wing * 0.052 * uMotion;
      p.x *= 1.0 + (0.5 + 0.5 * flap) * wing * 0.15 * uMotion;
      p.x += tail * sin(beat + p.y * 5.0) * 0.027 * uMotion;
    } else {
      p.x += tail * sin(beat + p.y * 6.0) * amplitude * uMotion;
    }

    vec2 bodySize = vec2(0.147, 0.263);
    if (vForm > 0.5 && vForm < 1.5) bodySize = vec2(0.065, 0.34);
    if (vForm > 1.5 && vForm < 2.5) bodySize = vec2(0.098, 0.31);
    if (vForm > 2.5 && vForm < 3.5) bodySize = vec2(0.17, 0.21);
    if (vForm > 3.5 && vForm < 4.5) bodySize = vec2(0.074, 0.22);
    if (vForm > 5.5 && vForm < 6.5) bodySize = vec2(0.128, 0.294);
    if (vForm > 7.5 && vForm < 8.5) bodySize = vec2(0.100, 0.302);
    if (vForm > 8.5 && vForm < 9.5) bodySize = vec2(0.067, 0.286);
    if (vForm > 9.5) bodySize = vec2(0.166, 0.22);
    float body = length((p - vec2(0.0, 0.10)) / bodySize);
    float peduncle = length((p - vec2(0.0, -0.16)) / vec2(0.046, 0.16));
    float finWidth = mix(0.025, 0.110, smoothstep(0.20, 0.40, -p.y));
    float fin = max(abs(p.x) / finWidth, max((p.y + 0.19) / 0.055,
      (-p.y - abs(p.x) * 0.45) / 0.36));
    float edge = min(min(body, peduncle), fin);
    if (vForm > 1.5 && vForm < 2.5) {
      float ridge = max(abs(p.x - 0.103) / 0.052 + (p.y - 0.055) * 2.6, abs(p.y - 0.055) / 0.138);
      edge = min(edge, ridge);
    }
    if (vForm > 2.5 && vForm < 3.5) {
      float wing = abs(p.x) / 0.27 + abs(p.y - 0.065 + abs(p.x) * 0.28) / 0.20;
      edge = min(edge, wing);
    }
    if (vForm > 3.5 && vForm < 4.5) {
      float head = length((p - vec2(0.047, 0.247)) / vec2(0.082, 0.088));
      float hook = length((p - vec2(-0.036, -0.13)) / vec2(0.062, 0.10));
      edge = min(body, min(head, hook));
    }
    if (vForm > 4.5 && vForm < 5.5) {
      float claw = length((vec2(abs(p.x), p.y) - vec2(0.129, 0.27)) / vec2(0.063, 0.12));
      edge = min(edge, claw);
    }
    if ((vForm > 5.5 && vForm < 6.5) || (vForm > 7.5 && vForm < 8.5)) {
      // Long body with swept fins, and the shovel-shaped head for hammerheads.
      float swept = abs(abs(p.x) - 0.108) / 0.107
        + abs(p.y - 0.086 + abs(p.x) * 0.83) / 0.092;
      edge = min(edge, swept);
      if (vForm > 7.5) {
        float hammer = length((p - vec2(0.0, 0.323)) / vec2(0.215, 0.067));
        edge = min(edge, hammer);
      }
    }
    if (vForm > 6.5 && vForm < 7.5) {
      float bend = 0.040 * sin(p.y * 12.0 + phase * 0.12);
      edge = length(vec2((p.x - bend) / 0.043, (p.y - 0.025) / 0.437));
    }
    if (vForm > 8.5 && vForm < 9.5) {
      float bill = length((p - vec2(0.0, 0.357)) / vec2(0.022, 0.15));
      edge = min(edge, bill);
    }
    if (vForm > 9.5) {
      // Rays have a full-width disc and whip tail, unlike the flying fish's short wings.
      float manta = step(10.5, vForm);
      float span = abs(p.x);
      float wing = span / mix(0.253, 0.294, manta)
        + abs(p.y - 0.105 + span * mix(0.30, 0.54, manta)) / 0.205;
      float whip = length(vec2((p.x + 0.012) / 0.022, (p.y + 0.225) / mix(0.27, 0.21, manta)));
      edge = min(body, min(wing, whip));
    }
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
const oceanWater = (point: { x: number; z: number }) => isFishingWater(false, point);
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

type LureCue = { castAt: number; biteAt: number; endAt: number; x: number; z: number; tx: number; tz: number; key?: string | null;
  profile: ShadowProfile; swim: number; caught?: boolean };

export function FishingShadows({ position, stream, fishing, collection }: {
  position: THREE.Vector3;
  stream?: boolean;
  fishing?: RefObject<FishingMotion>;
  collection?: Pick<FishingLedger, "shy" | "clockOffset">;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const attach = useCallback((layer: THREE.InstancedMesh | null) => {
    mesh.current = layer;
    const restore = excludeFromWaterReflection(layer);
    return () => {
      mesh.current = null;
      restore?.();
    };
  }, []);
  const cache = useRef<{ x: number; z: number; site?: FishingSite; school: number; shadows: Array<FishShadow & { profile: ShadowProfile; swim: number }> }>({
    x: Infinity, z: Infinity, school: -1, shadows: [],
  });
  const lastCue = useRef<LureCue | null>(null);
  const seenCast = useRef(0);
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
  const swimPose = useRef({ x: 0, z: 0, facing: 0 });
  const assets = useMemo(() => {
    // Small triangles on the decal also keep it close where the sea grid bends.
    const geometry = new THREE.PlaneGeometry(.62, 1.12, 6, 10).rotateX(Math.PI / 2);
    const opacity = new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("fishOpacity", opacity);
    geometry.setAttribute("fishForm", new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("fishSwim", new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage));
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
    const now = Date.now(), state = fishing?.current;
    const creek = stream ?? (Math.abs(position.z) < 26 && Math.abs(position.x - streamSection(position.z).x) < 18);
    const site: FishingSite = creek ? "stream" : position.z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
    const offset = collection?.clockOffset ?? 0;
    const school = schoolTime(now - offset);
    if (!creek && seaDistance(position.x, position.z) < -16) {
      layer.count = 0;
      return;
    }
    if (cache.current.site !== site || cache.current.school !== school || Math.hypot(position.x - cache.current.x, position.z - cache.current.z) > SHADOW_CACHE_UPDATE) {
      cache.current = {
        x: position.x, z: position.z, site, school,
        shadows: shadowsNear(position, SHADOW_CACHE_RADIUS, point => isFishingWater(creek, point))
          .map(fish => {
            const profile = SHADOW_PROFILES[shadowSpecies(site, fish, school)];
            return { ...fish, profile, swim: shadowSwimStyle(profile) };
          }),
      };
    }
    const { shadows } = cache.current;
    const transform = pose.current;
    const reduced = state?.reduced ?? reduceMotion.current;
    const time = clock.elapsedTime;
    const shader = layer.material as THREE.ShaderMaterial;
    shader.uniforms.uTime.value = time;
    shader.uniforms.uMotion.value = reduced ? 0 : 1;
    shader.uniforms.uStream.value = creek ? 1 : 0;
    const y = creek ? STREAM_LEVEL + .012 : SEA.level + .028;
    if (state?.castAt && state.target && state.lure && seenCast.current !== state.castAt) {
      seenCast.current = state.castAt;
      const profile = state.lureProfile ?? [1, 1] as const;
      lastCue.current = {
        castAt: state.castAt, biteAt: state.biteAt, endAt: state.endAt,
        x: state.lure.x, z: state.lure.z, tx: state.target.x, tz: state.target.z,
        key: state.lureKey, profile, swim: shadowSwimStyle(profile),
      };
      releaseAt.current = 0;
    }
    const cue = lastCue.current;
    if (cue && !releaseAt.current) {
      if (state?.reelAt) {
        releaseAt.current = state.reelAt;
        cue.caught = state.caught;
      }
      else if (!state?.castAt) releaseAt.current = now;
      else if (now >= cue.endAt) releaseAt.current = cue.endAt;
    }
    const leave = releaseAt.current;
    const elapsed = leave ? Math.max(0, now - leave) : 0;
    if (leave && elapsed > 2400) lastCue.current = null;
    const opacity = layer.geometry.getAttribute("fishOpacity") as THREE.InstancedBufferAttribute;
    const form = layer.geometry.getAttribute("fishForm") as THREE.InstancedBufferAttribute;
    const swimStyle = layer.geometry.getAttribute("fishSwim") as THREE.InstancedBufferAttribute;
    let count = 0;
    function place(x: number, z: number, heading: number, profile: ShadowProfile, swim: number, alpha: number) {
      const visible = alpha * shadowOpacity(Math.hypot(position.x - x, position.z - z));
      if (visible < .002 || count >= SHADOW_CAP) return;
      transform.position.set(x, y, z);
      transform.rotation.set(0, heading, 0);
      transform.scale.setScalar(profile[1]);
      transform.updateMatrix();
      layer!.setMatrixAt(count, transform.matrix);
      form.setX(count, profile[0]);
      swimStyle.setX(count, swim);
      opacity.setX(count++, visible);
    }
    for (const fish of shadows) {
      const matched = cue && (cue.key ? cue.key === fish.key : Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01);
      const returning = matched ? (leave ? smooth(elapsed, 1200, 2400) : 0) : 1;
      const alpha = shadowCooldownOpacity(collection?.shy[fish.key], now) * returning;
      if (alpha <= 0) continue;
      if (!creek) {
        const swam = oceanShadowPose(fish, now - offset, oceanWater, swimPose.current);
        place(swam.x, swam.z, swam.facing, fish.profile, fish.swim, alpha);
        continue;
      }
      const phase = time * .54 + fish.x * .83 + fish.z * .37;
      const radius = reduced ? 0 : .22 * fish.size;
      const along = radius * Math.sin(phase), across = radius * .46 * Math.cos(phase);
      const sin = Math.sin(fish.facing), cos = Math.cos(fish.facing);
      // Keep the head readable: this is the same direction the encounter tests for a cast.
      const heading = fish.facing + (reduced ? 0 : Math.sin(phase) * .1);
      const x = fish.x + sin * along + cos * across;
      const z = fish.z + cos * along - sin * across;
      const swim = stayInWater(creek, fish, { x, z });
      place(swim.x, swim.z, heading, fish.profile, fish.swim, alpha);
    }
    const leavingOpacity = leave ? shadowReleaseOpacity(Boolean(cue?.caught), elapsed) : 1;
    if (cue && leavingOpacity > 0) {
      const baited = !cue.key && Math.hypot(cue.x - cue.tx, cue.z - cue.tz) < .01;
      const time = leave || now;
      const toward = smooth(time, cue.castAt + 830, Math.max(cue.castAt + 1490, cue.biteAt - 970));
      const dx = cue.tx - cue.x, dz = cue.tz - cue.z;
      let x = mix(cue.x, cue.tx - dx * .10, toward);
      let z = mix(cue.z, cue.tz - dz * .10, toward);
      const towardHeading = Math.atan2(dx, dz);
      const original = shadows.find(fish => cue.key ? cue.key === fish.key : Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01);
      const originalHeading = original && !creek
        ? oceanShadowPose(original, cue.castAt - offset, oceanWater, swimPose.current).facing : original?.facing;
      let heading = lerpAngle(originalHeading ?? towardHeading, towardHeading, smooth(time, cue.castAt + 610, cue.castAt + 1210));
      if (baited) z -= .74 * (1 - toward);
      if (!reduced && !leave && toward < .99) {
        const bend = Math.sin(toward * Math.PI) * .16;
        x += Math.cos(heading) * bend;
        z -= Math.sin(heading) * bend;
      }
      ({ x, z } = stayInWater(creek, cue, { x, z }));
      if (leave && !cue.caught && !reduced) {
        heading += Math.PI * .77;
        const travel = 1.85 * smooth(elapsed, 0, 1150);
        const next = { x: x + Math.sin(heading) * travel, z: z + Math.cos(heading) * travel };
        ({ x, z } = stayInWater(creek, { x, z }, next));
      }
      const fade = (baited ? smooth(time, cue.castAt + 700, cue.castAt + 1240) : 1) * leavingOpacity;
      place(x, z, heading, cue.profile, cue.swim, fade);
    }
    layer.count = count;
    layer.instanceMatrix.needsUpdate = true;
    opacity.needsUpdate = true;
    form.needsUpdate = true;
    swimStyle.needsUpdate = true;
  });

  return <instancedMesh name="fish-shadows" ref={attach} args={[assets.geometry, assets.material, SHADOW_CAP]} frustumCulled={false} renderOrder={4} />;
}
