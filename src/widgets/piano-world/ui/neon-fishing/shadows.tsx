"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { streamSection } from "../../engine/island";
import { SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { lerpAngle } from "../../engine/physics";
import { debugSeam } from "../../lib/debug-seam";
import { specimen } from "../../lib/fish-record";
import { FISH, type Fish } from "../../lib/fishing-catalog";
import { onFishingReef } from "../../engine/hall-reefs";
import { oceanShadowPose, pursuit, SHADOW_CACHE_RADIUS, SHADOW_CACHE_UPDATE, SHADOW_PROFILES, SWIM_STYLE, schoolRevision, shadowCooldownOpacity, shadowOpacity, shadowReleaseOpacity, schoolNear, swimmingWater, shadowSwimStyle, type FishShadow, type ShadowProfile } from "../../fishing-water";
import { worldNow } from "../../world-clock";
import { escapeTurn, feedingPose, routeHeading } from "../../lib/feeding-motion";
import { SPLASH_MS } from "../../lib/fishing-encounter";
import type { FishingLedger, FishingSite } from "../../lib/neon-fishing";
import { SEA_GRID_HEIGHT_GLSL, SEA_SURFACE_GLSL } from "../island/sea-surface";
import { excludeFromWaterReflection } from "../island/water-reflection";

const shadowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uStream;
  attribute vec2 fishMark;
  attribute float fishOpacity;
  attribute float fishForm;
  attribute float fishSwim;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vMark;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying vec2 vWaterXZ;
  ${SEA_SURFACE_GLSL}
  ${SEA_GRID_HEIGHT_GLSL}
  void main() {
    vUv = uv;
    vFishOpacity = fishOpacity;
    vMark = fishMark;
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
  varying vec2 vMark;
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
    float opacity = mix(0.46, 0.49, uStream) * (0.93 + 0.07 * ripple);
    vec3 ink = vMark.x > 1.5 ? vec3(.68,.85,.96) : vMark.x > .5 ? vec3(.98,.53,.08) : uInk;
    float cover = smoothstep(vMark.y - .08, vMark.y + .08, p.y);
    gl_FragColor = vec4(ink, silhouette * opacity * vFishOpacity * cover);
    if (vForm < -.5) {
      float grains = .67 + .33*sin(95.0*p.x + phase)*cos(79.0*p.y);
      gl_FragColor = vec4(.82,.64,.35, (1.0-smoothstep(.02,.3,length(p)))*grains*vFishOpacity);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SHADOW_CAP = 80;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const creekWater = (point: { x: number; z: number }) => isFishingWater(true, point);
const oceanWater = (point: { x: number; z: number }) => isFishingWater(false, point);
type Water = typeof creekWater;
function stayInWater(water: Water, from: { x: number; z: number }, to: { x: number; z: number }) {
  // Check the middle as well so a short dash can't skip across a rock.
  const mid = { x: mix(from.x, to.x, .5), z: mix(from.z, to.z, .5) };
  const clear = water(mid);
  if (clear && water(to)) return to;
  let lo = clear ? .5 : 0, hi = clear ? 1 : .5;
  for (let i = 0; i < 5; i++) {
    const t = (lo + hi) * .5;
    if (water({ x: mix(from.x, to.x, t), z: mix(from.z, to.z, t) })) lo = t;
    else hi = t;
  }
  return { x: mix(from.x, to.x, lo), z: mix(from.z, to.z, lo) };
}

type LureCue = { tint: number; sand: boolean; castAt: number; biteAt: number; endAt: number; x: number; z: number; tx: number; tz: number; key?: string | null;
  water: Water; encounter?: FishingMotion["encounter"]; profile: ShadowProfile; swim: number; caught?: boolean };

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
  const cache = useRef<{ x: number; z: number; site?: FishingSite; school: number; shadows: Array<FishShadow & { species: Fish; tint: number; hiding: boolean; entered: number; heading?: number; water: Water; profile: ShadowProfile; swim: number }> }>({
    x: Infinity, z: Infinity, school: -1, shadows: [],
  });
  const lastCue = useRef<LureCue | null>(null);
  const seenCast = useRef<string | number>(0);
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
    geometry.setAttribute("fishMark", new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("fishForm", new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("fishSwim", new THREE.InstancedBufferAttribute(new Float32Array(SHADOW_CAP), 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      vertexShader: shadowVertex,
      fragmentShader: shadowFragment,
      uniforms: {
        uTime: { value: 0 },
        uMotion: { value: 0 },
        uStream: { value: 0 },
        uInk: { value: new THREE.Color("#09283a") },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    return { geometry, material };
  }, []);
  useEffect(() => () => {
    assets.geometry.dispose();
    assets.material.dispose();
  }, [assets]);

  useFrame(({ clock }, dt) => {
    const layer = mesh.current;
    if (!layer) return;
    const now = Date.now(), state = fishing?.current;
    const creek = stream ?? (Math.abs(position.z) < 26 && Math.abs(position.x - streamSection(position.z).x) < 18);
    const site: FishingSite = creek ? "stream" : position.z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
    const offset = now - worldNow(now);
    const lock = state?.lureKey && state.encounter && !state.reelAt && now < state.castAt + state.encounter.notice;
    const school = schoolRevision(lock ? state.encounter?.school ?? state.castAt - offset : now - offset);
    if (!creek && seaDistance(position.x, position.z) < -16) {
      layer.count = 0;
      return;
    }
    if (cache.current.site !== site || cache.current.school !== school || Math.hypot(position.x - cache.current.x, position.z - cache.current.z) > SHADOW_CACHE_UPDATE) {
      const previous = cache.current;
      cache.current = {
        x: position.x, z: position.z, site, school,
        shadows: schoolNear(site, position, SHADOW_CACHE_RADIUS, school, creek ? creekWater : oceanWater)
          .map(fish => {
            const base = SHADOW_PROFILES[fish.species];
            const sample = specimen(fish.species, fish.key, school);
            const tint = sample.color === "pearl" ? 2 : sample.color === "gold" ? 1 : 0;
            const profile: ShadowProfile = [base[0], base[1] * (.5 + sample.mm / (20 * FISH[fish.species].cm))];
            const hiding = FISH[fish.species].role === "shelter" && onFishingReef(fish, 2);
            const prior = previous.site === site && previous.shadows.find(f => f.key === fish.key);
            const entered = prior && prior.species === fish.species ? prior.entered : now;
            return { ...fish, profile, tint, hiding, entered, heading: prior && prior.species === fish.species ? prior.heading : undefined, swim: shadowSwimStyle(profile) };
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
    const lineId = state?.lineId ?? state?.castAt;
    if (state?.castAt && state.target && state.lure && seenCast.current !== lineId) {
      seenCast.current = lineId!;
      const selected = shadows.find(fish => fish.key === state.lureKey);
      const profile = selected?.profile ?? state.lureProfile ?? [1, 1] as const;
      lastCue.current = {
        tint: selected?.tint ?? 0, sand: !!selected && FISH[selected.species].role === "sand",
        castAt: state.castAt, biteAt: state.biteAt, endAt: state.endAt,
        x: state.lure.x, z: state.lure.z, tx: state.target.x, tz: state.target.z,
        water: swimmingWater(creek ? creekWater : oceanWater, state.encounter?.minShore ?? 0, selected ? FISH[selected.species].rockRadius : profile[1] * .65),
        encounter: state.encounter, key: state.lureKey, profile, swim: shadowSwimStyle(profile),
      };
      releaseAt.current = 0;
    }
    const cue = lastCue.current;
    const sameLine = state && lineId === seenCast.current;
    const pending = sameLine ? state.pendingReelAt : undefined;
    // Local time can pass the estimated deadline while the receipt is in flight.
    // A confirmed lift always supersedes a predicted escape, even on the final frame.
    if (cue && sameLine && state.reelAt) {
      releaseAt.current = state.reelAt;
      cue.caught = state.caught && cue.encounter?.outcome !== "observe";
    } else if (cue && pending != null) {
      releaseAt.current = 0;
    } else if (cue && !releaseAt.current) {
      if (!sameLine) releaseAt.current = now;
      else if (now > cue.endAt) releaseAt.current = cue.endAt;
    }
    const leave = releaseAt.current;
    const elapsed = leave ? Math.max(0, now - leave) : 0;
    if (leave && elapsed > 2400) lastCue.current = null;
    const opacity = layer.geometry.getAttribute("fishOpacity") as THREE.InstancedBufferAttribute;
    const form = layer.geometry.getAttribute("fishForm") as THREE.InstancedBufferAttribute;
    const swimStyle = layer.geometry.getAttribute("fishSwim") as THREE.InstancedBufferAttribute;
    const marks = layer.geometry.getAttribute("fishMark") as THREE.InstancedBufferAttribute;
    let count = 0;
    function place(x: number, z: number, heading: number, profile: ShadowProfile, swim: number, alpha: number, tint = 0, cover = -1, scale = 1) {
      const visible = alpha * shadowOpacity(Math.hypot(position.x - x, position.z - z));
      if (visible < .002 || count >= SHADOW_CAP) return;
      transform.position.set(x, y, z);
      transform.rotation.set(0, heading, 0);
      transform.scale.setScalar(profile[1] * scale);
      marks.setXY(count, tint, cover);
      transform.updateMatrix();
      layer!.setMatrixAt(count, transform.matrix);
      form.setX(count, profile[0]);
      swimStyle.setX(count, swim);
      opacity.setX(count++, visible);
    }
    const approachAt = cue ? cue.castAt + (cue.encounter?.notice ?? 0) : 0;
    for (const fish of shadows) {
      const matched = cue && (!leave || leave >= approachAt) && now >= approachAt && (cue.key ? cue.key === fish.key : Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01);
      const returning = matched ? (leave ? smooth(elapsed, 1200, 2400) : 0) : 1;
      const schoolAlpha = reduced ? 1 : smooth(now - fish.entered, 0, 550);
      const alpha = shadowCooldownOpacity(collection?.shy[fish.key], now) * returning * schoolAlpha;
      const role = FISH[fish.species].role;
      // The rest of the shoal stays in the water when the lead fish takes the bait.
      if (alpha <= 0 && role !== "school") continue;
      const swam = oceanShadowPose(fish, now - offset, fish.water, swimPose.current);
      let facing = swam.facing;
      let panic = 0;
      if (state?.target && state.encounter?.frightened?.includes(fish.key)) {
        const elapsed = now - state.castAt - SPLASH_MS;
        const flight = smooth(elapsed, 0, 700) * (1 - smooth(elapsed, 750, 1800));
        panic = flight;
        if (flight > 0) {
          const away = Math.atan2(swam.x - state.target.x, swam.z - state.target.z);
          const end = stayInWater(fish.water, swam, { x: swam.x + Math.sin(away) * flight, z: swam.z + Math.cos(away) * flight });
          swam.x = end.x;
          swam.z = end.z;
          facing = lerpAngle(facing, away, flight);
        }
      }
      // Limit sudden reversals near a stationary point, including the followers' formation.
      if (fish.heading != null) facing = lerpAngle(fish.heading, facing, 1 - Math.exp(-dt * (panic ? 17 : 10)));
      fish.heading = facing;
      const cover = fish.hiding ? -.12 + .18 * Math.sin((now - offset) * .001 + fish.cellX) + panic * .18 : -1;
      const puff = fish.species === "pufferfish" && !reduced ? 1 + .48 * panic : 1;
      place(swam.x, swam.z, facing, fish.profile, fish.swim, role === "sand" ? alpha * .68 : alpha, fish.tint, cover, puff);
      // The lead shadow is the catchable territory. Reserve one slot for every lead and the lure.
      if (role === "school") {
        const alarm = matched && leave ? elapsed
          : state?.encounter?.frightened?.includes(fish.key) ? now - state.castAt - SPLASH_MS : -1;
        for (let i = 1; i <= 4 && count < SHADOW_CAP - shadows.length - 1; i++) {
          const lag = i * 115;
          const startled = smooth(alarm, lag, lag + 410) * (1 - smooth(alarm, lag + 500, lag + 1800));
          const scatter = reduced ? 0 : Math.max(startled, fish.chase ? pursuit(fish.chase, now - offset - lag) : 0);
          const sign = i % 2 ? -1 : 1;
          const side = sign * (.24 + i * .065 + scatter * .68);
          const back = .28 * Math.ceil(i / 2) + (reduced ? 0 : .07 * Math.sin(time * 3 + i));
          const x = swam.x + Math.cos(facing) * side - Math.sin(facing) * back;
          const z = swam.z - Math.sin(facing) * side - Math.cos(facing) * back;
          const follow = stayInWater(fish.water, swam, { x, z });
          const clearance = Math.hypot(follow.x - swam.x, follow.z - swam.z);
          place(follow.x, follow.z, facing + sign * scatter, fish.profile, fish.swim,
            schoolAlpha * .65 * smooth(clearance, .08, .32), 0, -1, .61);
        }
      }
    }
    const leavingOpacity = leave ? shadowReleaseOpacity(Boolean(cue?.caught), elapsed) : 1;
    if (debugSeam) debugSeam.lureShadow = !cue || !leavingOpacity ? "hidden"
      : pending != null ? "pending" : leave ? "leaving" : "active";
    if (cue && now >= approachAt && leavingOpacity > 0 && (!leave || leave >= approachAt)) {
      const baited = !cue.key && Math.hypot(cue.x - cue.tx, cue.z - cue.tz) < .01;
      const time = pending ?? (leave || now);
      const toward = cue.encounter
        ? THREE.MathUtils.clamp((time - approachAt) / Math.max(1, cue.encounter.arrival - cue.encounter.notice), 0, 1)
        : smooth(time, cue.castAt + 830, Math.max(cue.castAt + 1490, cue.biteAt - 970));
      const dx = cue.tx - cue.x, dz = cue.tz - cue.z;
      let x = mix(cue.x, cue.tx - dx * .10, toward);
      let z = mix(cue.z, cue.tz - dz * .10, toward);
      const towardHeading = Math.atan2(dx, dz);
      const original = shadows.find(fish => cue.key ? cue.key === fish.key : Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01);
      const originalHeading = original ? oceanShadowPose(original, approachAt - offset, cue.water, swimPose.current).facing : undefined;
      let heading = lerpAngle(originalHeading ?? towardHeading, towardHeading, smooth(time, cue.castAt + 610, cue.castAt + 1210));
      let anchor: { x: number; z: number } = cue;
      if (cue.encounter) {
        const via = cue.encounter.via;
        const first = via ? Math.hypot(via.x - cue.x, via.z - cue.z) : 0;
        const second = via ? Math.hypot(cue.tx - via.x, cue.tz - via.z) : 0;
        const part = via ? first / (first + second) : 0;
        const turning = via && toward < part;
        const from = via && !turning ? via : cue;
        anchor = from;
        const dest = turning ? via : { x: cue.tx, z: cue.tz };
        const t = via ? turning ? toward / part : (toward - part) / (1 - part) : toward;
        const style = cue.encounter.motion ?? cue.encounter.behavior;
        const progress = style === "ambush" ? t * t : style === "chase" ? t * (.65 + .35 * t) : t;
        x = mix(from.x, dest.x, progress);
        z = mix(from.z, dest.z, progress);
        const bearing = Math.atan2(dest.x - from.x, dest.z - from.z);
        const direction = via ? routeHeading(Math.atan2(via.x - cue.x, via.z - cue.z),
          Math.atan2(cue.tx - via.x, cue.tz - via.z), toward, part) : bearing;
        heading = lerpAngle(originalHeading ?? direction, direction, smooth(time, approachAt, approachAt + 300));
        // Aim the nose at the bait. Keep the centre on the final clear segment.
        if (!turning && !baited && cue.encounter.outcome !== "observe") {
          const length = Math.hypot(dest.x - from.x, dest.z - from.z);
          const setback = Math.min(length * .7, cue.profile[1] * .34) * progress;
          x -= Math.sin(bearing) * setback;
          z -= Math.cos(bearing) * setback;
        }
        if (toward >= 1 && time <= cue.biteAt && !reduced) {
          const wait = (time - cue.castAt - cue.encounter.arrival) / Math.max(1, cue.biteAt - cue.castAt - cue.encounter.arrival);
          let contact = 0;
          for (const tap of cue.encounter.taps) {
            contact = Math.max(contact, 1 - Math.abs(cue.biteAt - time - tap) / 150);
          }
          const { side, forward, turn } = feedingPose(style, wait, contact);
          anchor = { x, z };
          x += Math.cos(bearing) * side + Math.sin(bearing) * forward;
          z += Math.cos(bearing) * forward - Math.sin(bearing) * side;
          heading += turn;
        }
      }
      if (baited) z -= .74 * (1 - toward);
      if (!cue.encounter && !reduced && !leave && toward < .99) {
        const bend = Math.sin(toward * Math.PI) * .16;
        x += Math.cos(heading) * bend;
        z -= Math.sin(heading) * bend;
      }
      ({ x, z } = stayInWater(cue.water, anchor, { x, z }));
      if (leave && !cue.caught && !reduced) {
        const observing = cue.encounter?.outcome === "observe";
        if (!observing) heading += escapeTurn(elapsed);
        const travel = 1.85 * smooth(elapsed, observing ? 0 : 110, 1150);
        const next = { x: x + Math.sin(heading) * travel, z: z + Math.cos(heading) * travel };
        ({ x, z } = stayInWater(cue.water, { x, z }, next));
      }
      const fade = (baited ? smooth(time, cue.castAt + 700, cue.castAt + 1240) : 1) * leavingOpacity;
      if (cue.sand && !reduced) {
        const puff = (time - approachAt) / 1050;
        if (puff >= 0 && puff < 1) {
          for (let i = 0; i < 5 && count < SHADOW_CAP - 1; i++) {
            const angle = i * 2.4;
            const px = cue.x + Math.cos(angle) * puff * .43, pz = cue.z + Math.sin(angle) * puff * .43;
            if (cue.water({ x: px, z: pz })) place(px, pz, angle, [-1, .5 + puff], 0, .42 * (1 - puff) * fade);
          }
        }
      }
      place(x, z, heading, cue.profile, cue.swim, fade, cue.tint);
    }
    layer.count = count;
    layer.instanceMatrix.needsUpdate = true;
    marks.needsUpdate = true;
    opacity.needsUpdate = true;
    form.needsUpdate = true;
    swimStyle.needsUpdate = true;
  });

  return <instancedMesh name="fish-shadows" ref={attach} args={[assets.geometry, assets.material, SHADOW_CAP]} frustumCulled={false} renderOrder={4} />;
}
