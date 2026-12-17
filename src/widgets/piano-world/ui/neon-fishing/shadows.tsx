"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { FishingMotion } from "@/entities/character";
import { isFishingWater } from "../../engine/hall-shore";
import { SPRING } from "../../engine/summit-water";
import { streamSection } from "../../engine/island";
import { addWaterRipple, SEA, STREAM_LEVEL, seaDistance } from "../../engine/water";
import { advanceGlide } from "./flying-fish";
import { createGliders } from "./flying-fish-layer";
import { advanceCentre, followTurn, makeFollowers, steer, swimHeading, trackSwim, turnWeight, type TurnState } from "./school-motion";
import { feedingStep, feedingTurn, type FeedingTurn } from "./feeding-turn";
import { lerpAngle } from "../../engine/physics";
import { debugSeam } from "../../lib/debug-seam";
import { fishMeasurements, shadowSize } from "./fish-scale";
import { specimen } from "../../lib/fish-record";
import { FISH, SPECIES, type Fish } from "../../lib/fishing-catalog";
import { onFishingReef } from "../../engine/hall-reefs";
import { schoolAlarm } from "../../swim-route";
import { oceanShadowPose, SHADOW_CACHE_UPDATE, SHADOW_PROFILES, schoolRevision, shadowCooldownOpacity, shadowOpacity, shadowReleaseOpacity, visibleSchool, swimmingWater, shadowSwimStyle, type FishShadow, type ShadowProfile } from "../../fishing-water";
import { worldNow } from "../../world-clock";
import { escapeOffset, escapeTurn, feedingPose, routeHeading } from "../../lib/feeding-motion";
import { LONG_FISH_MM, SPLASH_MS } from "../../lib/fishing-encounter";
import type { FishingSite } from "../../lib/neon-fishing";
import type { FishCollection } from "../../lib/world-harbor-view";
import { BELL_MARK, createShadowLayer, SHADOW_CAP, uprightSeahorse } from "./shadow-material";
import { excludeFromWaterReflection } from "../island/water-reflection";

// Match the alphabetic layout in scripts/bake-fish-relief.mjs.
// The bell trout shares the trout skeleton and baked silhouette. Keep all atlas indices stable.
const tiles: Fish[] = SPECIES.filter(id => id !== "bellTrout").sort();
const tileOf = new Map(tiles.map((id, i) => [SHADOW_PROFILES[id], i]));
tileOf.set(SHADOW_PROFILES.bellTrout, tileOf.get(SHADOW_PROFILES.trout)!);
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

type LureCue = TurnState & { tile: number; phase: number; tint: number; sand: boolean; castAt: number; biteAt: number; endAt: number; x: number; z: number; tx: number; tz: number; key?: string | null;
  turn?: FeedingTurn;
  departure?: { x: number; z: number; heading: number };
  water: Water; encounter?: FishingMotion["encounter"]; profile: ShadowProfile; swim: number; caught?: boolean };

type RenderFish = FishShadow & TurnState & {
  species: Fish;
  generation: number;
  tile: number;
  tint: number;
  hiding: boolean;
  entered: number;
  phase: number;
  followers?: ReturnType<typeof makeFollowers>;
  resting?: { since: number; until: number };
  water: Water;
  profile: ShadowProfile;
  swim: number;
};
type SchoolCache = { x: number; z: number; site?: FishingSite; school: number; shadows: RenderFish[];
  replacements?: FishCollection["replacements"]; shy?: FishCollection["shy"]; nextArrival?: number };

export function updateSchool(previous: SchoolCache, position: THREE.Vector3, site: FishingSite, school: number, now: number,
  residents?: Pick<FishCollection, "shy" | "replacements">): SchoolCache {
  const { replacements, shy } = residents ?? {};
  const { x, z } = position;
  if (previous.site === site && previous.school === school && previous.replacements === replacements
    && previous.shy === shy && now < (previous.nextArrival ?? Infinity)
    && Math.hypot(x - previous.x, z - previous.z) <= SHADOW_CACHE_UPDATE) return previous;

  const priorByKey = previous.site === site ? new Map(previous.shadows.map(f => [f.key, f])) : null;
  const shadows: RenderFish[] = [];
  let nextArrival = Infinity;
  // Keep the old route and its swimmers even if the next resident is solo or
  // the cell is empty. Never manufacture followers when loading a saved cooldown.
  if (shy) for (const [key, until] of Object.entries(shy)) {
    if (until <= now) continue;
    nextArrival = Math.min(nextArrival, until);
    const prior = priorByKey?.get(key);
    if (prior?.followers?.some(m => Number.isFinite(m.heading))) {
      shadows.push({ ...prior, resting: { since: prior.resting?.since ?? now, until } });
    }
  }
  for (const fish of visibleSchool(site, position, school, true, replacements)) {
    if ((shy?.[fish.key] ?? 0) > now) continue;
    const base = SHADOW_PROFILES[fish.species];
    const sample = specimen(fish.species, fish.key, school, fish.generation);
    // The pond's two bars are independent of the specimen's rare colour.
    const color = sample.color === "pearl" ? 2 : sample.color === "gold" ? 1 : 0;
    const tint = fish.species === "bellTrout" ? color + BELL_MARK : color;
    const profile = shadowSize(fish.species, sample.mm);
    const hiding = FISH[fish.species].role === "shelter" && onFishingReef(fish, 2);
    const prior = priorByKey?.get(fish.key);
    const same = prior?.species === fish.species && prior.generation === fish.generation && !prior.resting;
    const phase = fish.facing * 3.7 + fish.cellX * 5.13 + fish.cellZ * 2.77;
    const followers = same ? prior.followers : FISH[fish.species].role === "school" ? makeFollowers(phase) : undefined;
    shadows.push({ ...fish, longBody: sample.mm >= LONG_FISH_MM, tile: tileOf.get(base)!, profile, tint, hiding, phase, followers, entered: same ? prior.entered : now,
      detour: same ? prior.detour : undefined,
      centre: same ? prior.centre : undefined, heading: same ? prior.heading : undefined, yawRate: same ? prior.yawRate : 0,
      tailBank: same ? prior.tailBank : 0, swim: shadowSwimStyle(profile) });
  }
  return { x, z, site, school, shadows, replacements, shy, nextArrival };
}

export function FishingShadows({ position, stream, fishing, collection }: {
  position: THREE.Vector3;
  stream?: boolean;
  fishing?: RefObject<FishingMotion>;
  collection?: FishCollection;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const attach = useCallback((layer: THREE.InstancedMesh | null) => {
    mesh.current = layer;
    if (!layer) return;
    layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const restore = excludeFromWaterReflection(layer);
    return () => {
      mesh.current = null;
      restore?.();
    };
  }, []);
  const cache = useRef<SchoolCache>({ x: Infinity, z: Infinity, school: -1, shadows: [] });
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
  const alarmPose = useRef({ x: 0, z: 0, facing: 0 });
  const swimPose = useRef({ x: 0, z: 0, facing: 0 });
  const assets = useMemo(createShadowLayer, []);
  const gliders = useMemo(createGliders, []);
  useEffect(() => {
    const restore = excludeFromWaterReflection(gliders.mesh);
    return () => { restore?.(); gliders.dispose(); };
  }, [gliders]);
  useEffect(() => {
    let active = true;
    const texture = new THREE.TextureLoader().load("/world/fish/relief-v1.png", map => {
      if (!active) return;
      assets.material.uniforms.uRelief.value = map;
      assets.material.uniforms.uReady.value = true;
    });
    return () => {
      active = false;
      assets.material.uniforms.uReady.value = false;
      assets.material.uniforms.uRelief.value = null;
      texture.dispose();
    };
  }, [assets]);
  useEffect(() => () => {
    assets.geometry.dispose();
    assets.material.dispose();
  }, [assets]);

  useFrame(({ clock, camera }, dt) => {
    const layer = mesh.current;
    if (!layer) return;
    gliders.mesh.count = 0;
    const now = Date.now(), state = fishing?.current;
    const summit = position.y > 10 && Math.abs(position.x - SPRING.x) < 19 && Math.abs(position.z - SPRING.z) < 19;
    const creek = stream ?? (summit || (Math.abs(position.z) < 26 && Math.abs(position.x - streamSection(position.z).x) < 18));
    const site: FishingSite = creek ? "stream" : position.z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
    const offset = now - worldNow(now);
    const lock = state?.lureKey && state.encounter && !state.reelAt && now < state.castAt + state.encounter.notice;
    const school = schoolRevision(lock ? state.encounter?.school ?? state.castAt - offset : now - offset);
    if (!creek && seaDistance(position.x, position.z) < -16) {
      layer.count = 0;
      return;
    }
    const residents = collection?.expired && now > collection.expired.end ? collection.expired : collection;
    cache.current = updateSchool(cache.current, position, site, school, now, residents);
    const { shadows } = cache.current;
    const { transform, marks, opacity, form, swimStyle, material: shader } = assets;
    const reduced = state?.reduced ?? reduceMotion.current;
    const time = clock.elapsedTime;
    shader.uniforms.uTime.value = time;
    shader.uniforms.uMotion.value = reduced ? 0 : 1;
    shader.uniforms.uStream.value = creek ? 1 : 0;
    const y = creek ? (summit ? SPRING.level : STREAM_LEVEL) + .012 : SEA.level + .028;
    const lineId = state?.lineId ?? state?.castAt;
    if (state?.castAt && state.target && state.lure && seenCast.current !== lineId) {
      seenCast.current = lineId!;
      const selected = shadows.find(fish => fish.key === state.lureKey);
      const tile = selected?.tile ?? (state.lureProfile && tileOf.get(state.lureProfile)) ?? -1;
      const profile = selected?.profile ?? (tile >= 0 && state.sample
        ? shadowSize(tiles[tile], state.sample.mm) : state.lureProfile ?? [1, 1] as const);
      lastCue.current = {
        tile, longBody: state.sample ? state.sample.mm >= LONG_FISH_MM : selected?.longBody,
        phase: selected?.phase ?? 0, tint: selected?.tint ?? 0, sand: !!selected && FISH[selected.species].role === "sand",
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
      cue.caught = state.caught;
    } else if (cue && pending != null) {
      releaseAt.current = 0;
    } else if (cue && !releaseAt.current) {
      if (!sameLine) releaseAt.current = now;
      else if (now > cue.endAt) releaseAt.current = cue.endAt;
    }
    const leave = releaseAt.current;
    const elapsed = leave ? Math.max(0, now - leave) : 0;
    if (leave && elapsed > 2400) lastCue.current = null;
    camera.updateMatrixWorld();
    let count = 0;
    function place(x: number, z: number, heading: number, profile: ShadowProfile, swim: number, alpha: number, tint = 0, cover = -1, scale = 1, phase = 0, tile = -1, bank = 0, spine?: { tailBank?: number; longBody?: boolean }, contact = 0) {
      const visible = alpha * shadowOpacity(Math.hypot(position.x - x, position.z - z));
      if (visible < .002 || count >= SHADOW_CAP) return;
      // Ordinary silhouettes point along the swim path. Seahorses keep their crown up.
      const size = profile[1] * scale;
      if (profile[0] === 4) {
        uprightSeahorse(transform, camera, x, y, z, size, heading);
      } else {
        const c = Math.cos(heading) * size, s = Math.sin(heading) * size;
        transform.set(c, 0, s, x, 0, size, 0, y, -s, 0, c, z, 0, 0, 0, 1);
      }
      layer!.setMatrixAt(count, transform);
      if (debugSeam && debugSeam.traceShadow && spine && "key" in spine && spine.key === debugSeam.traceShadow) {
        const matrix = transform.elements;
        debugSeam.onShadow?.(tint >= BELL_MARK ? "bellTrout" : tiles[tile], matrix[12], matrix[14], matrix[8], matrix[10]);
      }
      marks.setXY(count, tint, cover);
      form.setX(count, profile[0]);
      swimStyle.setX(count, swim);
      assets.phase.setX(count, phase);
      assets.tile.setX(count, tile);
      // A long spine still flexes at a low angular speed.
      const bend = spine?.longBody ? bank * (1 + .55 * turnWeight(size)) : bank;
      const turn = reduced || profile[0] === 4 ? 0 : Math.max(-1, Math.min(1, bend));
      assets.bank.setXYZ(count, turn, spine ? followTurn(spine, turn, size, dt) : 0, contact);
      opacity.setX(count++, visible);
    }
    const approachAt = cue ? cue.castAt + (cue.encounter?.notice ?? 0) : 0;

    for (const fish of shadows) {
      const matched = cue && (!leave || leave >= approachAt) && now >= approachAt && (cue.key ? cue.key === fish.key : Math.hypot(fish.x - cue.x, fish.z - cue.z) < .01);
      const returning = matched ? (leave ? smooth(elapsed, 1200, 2400) : 0) : 1;
      const schoolAlpha = reduced ? 1 : smooth(now - fish.entered, 0, 550);
      const visibility = fish.resting ? schoolAlpha : shadowCooldownOpacity(residents?.shy[fish.key], now) * schoolAlpha;
      if (visibility <= 0) continue;
      const alpha = fish.resting ? 0 : visibility * returning;
      const role = FISH[fish.species].role;
      // The rest of the shoal stays in the water when the lead fish takes the bait.
      if (alpha <= 0 && role !== "school") continue;
      const swam = oceanShadowPose(fish, now - offset, fish.water, swimPose.current);
      let facing = swam.facing;
      let panic = 0;
      if (state?.target && state.encounter?.frightened?.includes(fish.key)) {
        const elapsed = now - state.castAt - SPLASH_MS;
        const flight = reduced ? 0 : smooth(elapsed, 0, 370) * (1 - smooth(elapsed, 950, 2150));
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
      const hover = fish.species === "seahorse";
      if (!reduced && !panic) {
        const t = time + fish.phase;
        facing += hover ? .13 * Math.sin(t * 1.42) : .055 * Math.sin(t * 2.1) + .038 * Math.sin(t * 3.7);
      }
      if (hover) {
        fish.heading = facing = lerpAngle(fish.heading ?? facing, facing, 1 - Math.exp(-dt * (hover ? 2.4 : 10)));
        fish.yawRate = 0;
      } else {
        facing = trackSwim(fish, swam, facing, dt, fish.profile[1], panic, fish.water);
      }
      const cover = fish.hiding ? -.12 + .18 * Math.sin((now - offset) * .001 + fish.cellX) + panic * .18 : -1;
      const puff = fish.species === "pufferfish" && !reduced ? 1 + .48 * panic : 1;
      place(swam.x, swam.z, facing, fish.profile, fish.swim, role === "sand" ? alpha * .68 : alpha, fish.tint, cover, puff, fish.phase, fish.tile, (fish.yawRate ?? 0)*.31, fish);
      // The lead shadow is the catchable territory. Reserve one slot for every lead and the lure.
      if (fish.followers) {
        const alarm = fish.resting ? now - fish.resting.since : matched && leave ? elapsed
          : state?.encounter?.frightened?.includes(fish.key) ? now - state.castAt - SPLASH_MS : -1;
        for (const member of fish.followers) {
          const lag = member.lag;
          const startled = smooth(alarm, lag, lag + 410) * (1 - smooth(alarm, lag + 500, lag + 1800));
          const scatter = reduced ? 0 : Math.max(startled, fish.chase ? schoolAlarm(fish.chase, now - offset - lag, swam, alarmPose.current) : 0);
          const previousHeading = member.heading;
          const airborne = member.glide !== undefined;
          const gliding = fish.species === "flyingfish" && advanceGlide(member, swam, fish.phase, time, dt, fish.water,
            !reduced && (airborne || (visibility > .9 && !fish.resting && Math.hypot(position.x - swam.x, position.z - swam.z) < 10)));
          if (!gliding) steer(member, fish.followers, swam, facing, dt, time, scatter, reduced, fish.water);
          if (gliding && airborne !== !!member.glide) addWaterRipple(member.x, member.z, time, airborne ? .65 : .35);
          let shade = 1;
          if (member.glide) {
            const glide = member.glide;
            const progress = (time - glide.start) / glide.duration;
            shade -= .76 * smooth(Math.min(progress, 1 - progress), 0, .2);
            gliders.draw(glide, member.x, member.z, member.heading, fish.profile[1] * fishMeasurements.flyingfish[5] * member.size, time);
          }
          const delta = Number.isFinite(previousHeading) ? member.heading - previousHeading : 0;
          const rate = Math.sin(delta) / Math.max(.001,dt);
          member.bank += (Math.max(-1, Math.min(1, rate*.24)) - member.bank) * (1-Math.exp(-dt*11));
          // Dive one at a time just before the next resident can appear.
          const fade = fish.resting ? smooth(fish.resting.until - now, lag * 2, lag * 2 + 1200) : 1;
          place(member.x, member.z, member.heading, fish.profile, fish.swim,
            visibility * .78 * fade * shade, 0, -1, member.size, member.phase, fish.tile, member.bank, member);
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
      if (cue.heading == null && original) {
        cue.heading = original.heading;
        cue.yawRate = original.yawRate;
        cue.tailBank = original.tailBank;
      }
      if (!cue.turn && !reduced && !baited && cue.encounter && cue.tile >= 0
        && cue.longBody && cue.profile[0] !== 4) {
        const [, , , side, forward] = fishMeasurements[tiles[cue.tile]];
        cue.turn = feedingTurn(original?.centre ? original : cue, { x: cue.tx, z: cue.tz }, cue.encounter.via, cue.profile[1],
          side, forward, cue.encounter.arrival - cue.encounter.notice);
      }
      const plan = reduced ? undefined : cue.turn;
      const steering = plan && toward < 1;
      let heading = lerpAngle(originalHeading ?? towardHeading, towardHeading, smooth(time, cue.castAt + 610, cue.castAt + 1210));
      let approach = 0;
      let anchor: { x: number; z: number } = cue;
      if (steering) {
        const step = feedingStep(plan, time - approachAt);
        ({ x, z, heading, anchor } = step);
        cue.heading = heading;
        cue.yawRate = step.yawRate;
        approach = step.contact;
      } else if (cue.encounter) {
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
        const bearing = plan?.end.heading ?? Math.atan2(dest.x - from.x, dest.z - from.z);
        const direction = via ? routeHeading(Math.atan2(via.x - cue.x, via.z - cue.z),
          Math.atan2(cue.tx - via.x, cue.tz - via.z), toward, part) : bearing;
        heading = plan?.end.heading ?? lerpAngle(originalHeading ?? direction, direction, smooth(time, approachAt, approachAt + 300));
        if (!turning) {
          // Share one progress curve with the mouth offset. Easing it separately
          // made the body reverse near the end of a short strike.
          approach = progress;
        }
        if (toward >= 1 && time <= cue.biteAt && !reduced) {
          const arrived = cue.castAt + cue.encounter.arrival;
          const wait = plan ? smooth(time, arrived, cue.biteAt) : (time - arrived) / Math.max(1, cue.biteAt - arrived);
          let contact = 0;
          for (const tap of cue.encounter.taps) {
            contact = Math.max(contact, 1 - Math.abs(cue.biteAt - time - tap) / 150);
          }
          const pose = feedingPose(style, wait, contact);
          // Keep a short inspection pause to a small nod.
          const strength = plan ? Math.min(1, (cue.biteAt - arrived) / 1400) : 1;
          // Broad hunters inspect from the side. A full orbit in the short
          // bite window would spin their tail through the float.
          const arc = Math.sin(Math.PI * wait);
          const probing = style === "circle";
          const side = probing ? .26 * arc : pose.side;
          const forward = probing ? -.28 * arc : pose.forward;
          // Once the mouth reaches the lure, inspect with a short nod.
          // A wide yaw here sweeps the entire body around a pinned snout.
          const limit = .42 / Math.max(1, cue.profile[1]);
          const turn = limit * Math.tanh((probing ? -.46 * arc : pose.turn) / limit);
          anchor = { x, z };
          x += strength * (Math.cos(bearing) * side + Math.sin(bearing) * forward);
          z += strength * (Math.cos(bearing) * forward - Math.sin(bearing) * side);
          heading += strength * turn;
        }
      }
      if (baited) z -= .74 * (1 - toward);
      if (!cue.encounter && !reduced && !leave && toward < .99) {
        const bend = Math.sin(toward * Math.PI) * .16;
        x += Math.cos(heading) * bend;
        z -= Math.sin(heading) * bend;
      }
      if (!steering && !reduced && cue.profile[0] !== 4) heading = swimHeading(cue, heading, dt, cue.profile[1], leave ? 1 : .35);
      // Apply the measured lip after steering, in the same frame as the renderer.
      if (!steering && approach && cue.tile >= 0) {
        const [, , , side, forward] = fishMeasurements[tiles[cue.tile]];
        const size = cue.profile[1];
        if (cue.profile[0] === 4) {
          uprightSeahorse(transform, camera, x, y, z, size, heading);
          const m = transform.elements;
          x -= approach * (m[0]*side + m[8]*forward);
          z -= approach * (m[2]*side + m[10]*forward);
        } else {
          x -= approach * size * (Math.cos(heading)*side + Math.sin(heading)*forward);
          z -= approach * size * (Math.cos(heading)*forward - Math.sin(heading)*side);
        }
      }
      ({ x, z } = stayInWater(cue.water, anchor, { x, z }));
      if (!plan && cue.encounter?.motion === "chase" && !leave) {
        // A nearby bait can already be over the head. Brake below it rather
        // than sliding a full snout length backwards to centre the texture.
        if (!cue.centre && original?.centre) cue.centre = { ...original.centre };
        const next = { x, z };
        advanceCentre(cue, next, heading, dt, 1, cue.water);
        x = next.x;
        z = next.z;
      }
      let bank = (cue.yawRate ?? 0) * .28;
      if (leave && !cue.caught && !reduced) {
        // Release the mouth before turning. Pivoting around a fixed hook
        // makes long bodies sweep backwards across the bait.
        const start = cue.departure ??= { x: cue.centre?.x ?? x, z: cue.centre?.z ?? z, heading };
        const turn = escapeTurn(elapsed, cue.profile[1], cue.longBody);
        heading = start.heading + turn;
        bank = bank * (1 - smooth(elapsed, 0, 200)) + .85 * Math.sin(turn / .77);
        const travel = escapeOffset(start.heading, elapsed, cue.profile[1], cue.longBody);
        const next = { x: start.x + travel.x, z: start.z + travel.z };
        ({ x, z } = stayInWater(cue.water, start, next));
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
      place(x, z, heading, cue.profile, cue.swim, fade, cue.tint, -1, 1, cue.phase, cue.tile, bank, cue, approach * (leave ? 1 - smooth(elapsed, 0, 380) : 1));
    }
    layer.count = count;
    if (gliders.mesh.count) gliders.mesh.instanceMatrix.needsUpdate = true;
    if (count) {
      layer.instanceMatrix.clearUpdateRanges();
      layer.instanceMatrix.addUpdateRange(0, count * 16);
      assets.data.clearUpdateRanges();
      assets.data.addUpdateRange(0, count * assets.data.stride);
      layer.instanceMatrix.needsUpdate = true;
      assets.data.needsUpdate = true;
    }
  });

  return <>
    <instancedMesh name="fish-shadows" ref={attach} args={[assets.geometry, assets.material, SHADOW_CAP]} frustumCulled={false} renderOrder={4} />
    <primitive object={gliders.mesh} />
  </>;
}
