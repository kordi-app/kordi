import { inSpring, nearSpring, SPRING } from "./summit-water";
import type { CastTarget } from "../fishing-target";
import { HALL_FRONT_PIER, HALL_PIER } from "./hall-pier";
import { HALL_FRONT_PIER_EDGES, HALL_PIER_EDGES, onHallPierDeck } from "./hall-pier-physics";
import { touchesFishingRock } from "./fishing-rocks";
import { nearFishingReef, onFishingReef } from "./hall-reefs";
import { BRIDGE_DEPTH, streamSection } from "./island";
import { seaDistance, SEA, STREAM_LEVEL, STREAM_ROCKS, waterLevelAt } from "./water";

export const HALL_WALK_BOUNDS = { x: SEA.halfX, zMin: HALL_PIER_EDGES.tipZ, zMax: HALL_FRONT_PIER_EDGES.tipZ };
export const HALL_CAST_LENGTH = 4.6;
export const HALL_AIM_RANGE = 9;
const decks = [[HALL_PIER, HALL_PIER_EDGES], [HALL_FRONT_PIER, HALL_FRONT_PIER_EDGES]] as const;

/** Stay on the actual sand or the planking over the water, including the northern and southern wings. */
export function onHallWalkableShore(x: number, z: number, radius: number) {
  // The visual surf washes back and forth a little inside the coastline's centre line.
  if (seaDistance(x, z) <= -0.75 - radius) return true;
  for (const [pier, edges] of decks) {
    const out = Math.sign(pier.z - pier.approachZ);
    if ((z - pier.approachZ) * out < 0 || (z - edges.tipZ) * out > -radius) continue;
    const onPlatform = (z - edges.platformZ) * out >= radius;
    const left = onPlatform ? edges.platformLeft : edges.left;
    const right = onPlatform ? edges.platformRight : edges.right;
    if (x >= left + radius && x <= right - radius) return true;
  }
  return false;
}

export function sharedFishingEdge(x: number, z: number) {
  return onHallPierDeck(x, z) || seaDistance(x, z) > -HALL_CAST_LENGTH;
}

/** Validate the exact splash point, whether picked on screen or along the avatar's heading. */
export function hallFishingTargetAt(x: number, z: number, target: CastTarget) {
  const shore = seaDistance(x, z);
  const distance = Math.hypot(target.x - x, target.z - z);
  if (!Number.isFinite(distance) || distance < 1 || distance > HALL_AIM_RANGE + 1e-6
      || shore < -HALL_CAST_LENGTH || (!onHallPierDeck(x, z) && shore > 0)) return null;
  const beyond = seaDistance(target.x, target.z);
  if (beyond < shore - 0.1 || !isFishingWater(false, target)
      || waterLevelAt(target.x, target.z) !== SEA.level) return null;
  if (!onHallPierDeck(x, z) && onHallPierDeck((x + target.x) / 2, (z + target.z) / 2)) return null;
  const site = z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
  return { site, x, z, targetX: target.x, targetZ: target.z, distance } as const;
}

export function hallFishingCastAt(x: number, z: number, heading: number) {
  return hallFishingTargetAt(x, z, {
    x: x + HALL_CAST_LENGTH * Math.sin(heading),
    z: z + HALL_CAST_LENGTH * Math.cos(heading),
  });
}

/** Only auto-aim can shift a landing point. Leave room for a fish beside submerged rocks. */
export function hallFishingDefault(x: number, z: number, heading: number) {
  const straight = hallFishingCastAt(x, z, heading);
  if (!straight) return null;
  // Start with enough clear water for a light stick movement. In narrow
  // coves keep the nearest safe option. Never snap a manually chosen point.
  const origin = { x: straight.targetX, z: straight.targetZ };
  if (!touchesFishingRock(origin, 1.15)) return straight;
  let fallback = touchesFishingRock(origin, .65) ? null : straight;
  for (const offset of [.5, 1, 1.5, 2, 2.5]) {
    for (const [distance, angle] of [[HALL_CAST_LENGTH - offset, heading], [HALL_CAST_LENGTH + offset, heading],
      [HALL_CAST_LENGTH, heading + offset / HALL_CAST_LENGTH], [HALL_CAST_LENGTH, heading - offset / HALL_CAST_LENGTH]]) {
      const point = { x: x + Math.sin(angle) * distance, z: z + Math.cos(angle) * distance };
      const aim = hallFishingTargetAt(x, z, point);
      if (!aim) continue;
      if (!touchesFishingRock(point, 1.15)) return aim;
      if (!fallback && !touchesFishingRock(point, .65)) fallback = aim;
    }
  }
  return fallback;
}

/** Facing an offshore rock is still facing the fishing ground, not the land. */
export function hallFishingApproachAt(x: number, z: number, heading: number) {
  const ahead = { x: x + HALL_CAST_LENGTH * Math.sin(heading), z: z + HALL_CAST_LENGTH * Math.cos(heading) };
  const straight = hallFishingTargetAt(x, z, ahead);
  if (straight || !onFishingReef(ahead)) return straight;
  for (const angle of [-.35, .35, -.7, .7]) {
    const water = hallFishingCastAt(x, z, heading + angle);
    if (water) return water;
  }
  return null;
}


export function nearXylophoneWater(x: number, y: number, z: number) {
  if (y < -0.15 || y > 0.75 || Math.abs(z) > 14) return false;
  const { x: center, halfWidth } = streamSection(z);
  const cross = Math.abs(x - center);
  return cross <= halfWidth + 3
    && (Math.abs(z) <= BRIDGE_DEPTH / 2 || cross >= halfWidth - 0.2);
}

export function fishingHabitat(stream: boolean, point: CastTarget) {
  if (stream) return "riffle";
  if (onFishingReef(point, 2)) return "reef";
  return seaDistance(point.x, point.z) < 7.5 ? "sand" : "open";
}

const MIN_SEA_DEPTH = .55;

/** A true result certifies every point in this disc, including the fish's rock clearance.
 * Near an obstacle the renderer falls back to checking the actual path. */
export function clearSeaDisc(home: CastTarget, radius: number, minShore: number, rockRadius: number) {
  return seaDistance(home.x, home.z) > Math.max(MIN_SEA_DEPTH, minShore) + radius
    && !onHallPierDeck(home.x, home.z, radius) && !nearFishingReef(home, radius)
    && !touchesFishingRock(home, radius + rockRadius);
}

export function isFishingWater(stream: boolean, target: CastTarget) {
  if (!stream) return seaDistance(target.x, target.z) >= MIN_SEA_DEPTH && !onHallPierDeck(target.x, target.z) && !onFishingReef(target);
  if (inSpring(target)) return true;
  if (Math.abs(target.z) < BRIDGE_DEPTH / 2 + 0.35 || Math.abs(target.z) > 19
      || waterLevelAt(target.x, target.z) !== STREAM_LEVEL) return false;
  const { x: center, halfWidth } = streamSection(target.z);
  return Math.abs(target.x - center) <= halfWidth - 0.28
      && !STREAM_ROCKS.some(rock => Math.hypot(target.x - rock.x, target.z - rock.z) < rock.r + 0.3);
}

export function streamFishingTargetAt(x: number, y: number, z: number, target: CastTarget) {
  const distance = Math.hypot(target.x - x, target.z - z);
  if (!(nearSpring(x,y,z) || nearXylophoneWater(x, y, z)) || !Number.isFinite(distance) || distance < 1 || distance > HALL_AIM_RANGE
      || !isFishingWater(true, target)) return null;
  return { site: "stream", targetX: target.x, targetZ: target.z, distance } as const;
}

export function streamFishingDefault(x: number, y: number, z: number, heading: number) {
  if (nearSpring(x,y,z)) return streamFishingTargetAt(x,y,z,{ x: SPRING.x, z: SPRING.z });
  return streamFishingTargetAt(x, y, z, {
    x: x + HALL_CAST_LENGTH * Math.sin(heading),
    z: z + HALL_CAST_LENGTH * Math.cos(heading),
  });
}
