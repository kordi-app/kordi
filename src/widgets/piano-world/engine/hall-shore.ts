import { HALL_FRONT_PIER, HALL_PIER } from "./hall-pier";
import { HALL_FRONT_PIER_EDGES, HALL_PIER_EDGES, onHallPierDeck } from "./hall-pier-physics";
import { seaDistance, SEA, waterLevelAt } from "./water";

export const HALL_WALK_BOUNDS = { x: SEA.halfX, zMin: HALL_PIER_EDGES.tipZ, zMax: HALL_FRONT_PIER_EDGES.tipZ };
export const HALL_CAST_LENGTH = 4.6;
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

/** Current world-space aim. The float must clear the coast and the boards and land on open sea. */
export function hallFishingCastAt(x: number, z: number, heading: number) {
  const shore = seaDistance(x, z);
  if (shore < -HALL_CAST_LENGTH || (!onHallPierDeck(x, z) && shore > 0)) return null;
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const targetX = x + HALL_CAST_LENGTH * dx, targetZ = z + HALL_CAST_LENGTH * dz;
  const beyond = seaDistance(targetX, targetZ);
  if (beyond < 0.55 || beyond < shore - 0.1 || onHallPierDeck(targetX, targetZ)
      || waterLevelAt(targetX, targetZ) !== SEA.level) return null;
  // Don't throw across somebody on the deck when casting from the beach beside it.
  if (!onHallPierDeck(x, z) && onHallPierDeck((x + targetX) / 2, (z + targetZ) / 2)) return null;
  const site = z < (SEA.zMin + SEA.zMax) / 2 ? "north" : "front";
  return { site, x, z, targetX, targetZ, distance: HALL_CAST_LENGTH } as const;
}
