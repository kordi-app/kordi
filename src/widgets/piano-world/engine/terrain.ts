import type { VoiceId } from "@/shared/lib/audio";

/**
 * Solid terrain for the open island: things you can stand on, walk up, bump
 * your head on and can't walk through — bridge bars, drums, tower stairs,
 * cliffs, invisible water edges. Same rules as the jump course's steps, but
 * footprints can be boxes, circles or strips with curved sides. Pure data + hit testing.
 */

export type Footprint =
  | { shape: "box"; x: number; z: number; w: number; d: number }
  | { shape: "strip"; x: number; z: number; w: number; d: number; sectionAt: (z: number) => { x: number; halfWidth: number } }
  | { shape: "circle"; x: number; z: number; r: number; sidePadding?: number };

/** Instrument voices the island's terrain plays (see shared/lib/audio/voices). */
export type TerrainVoice = VoiceId;

export interface Solid {
  foot: Footprint;
  /** top surface height */
  top: number;
  /** A walkable tread blends the rise between consecutive tread centres. */
  stair?: { dx: number; dz: number; rise: number; run: number; offset?: number };
  /** Permit a descending platform to dock over a waiting player. */
  oneWay?: boolean;
  /** underside height (head bonks / walking beneath) */
  bottom: number;
  /** A narrow post or rail should only affect the camera on contact. */
  cameraContactOnly?: boolean;
  /** sounded when you step onto it */
  sound?: { voice: TerrainVoice; midi: number };
  /** landing launches you back up at JUMP_SPEED × bounce */
  bounce?: number;
  /** renderer animation key (e.g. "drum:3"), echoed back in hit events */
  tag?: string;
  /**
   * Only there while its gate is open (see {@link terrainGates}): the star steps
   * and the sky island appear one by one when the midnight bell tolls.
   */
  gate?: number;
  /** Optional scene-owned collider that can be removed without rebuilding the terrain grid. */
  isPresent?: () => boolean;
}

/**
 * How many gated solids exist right now: a solid with `gate` g is there when
 * g < open. Written once a frame by the world (from the sky's state), read by
 * every query below — the same shared-runtime pattern as the course's clock.
 */
export const terrainGates = { open: 0 };
const absent = (s: Solid) => (s.gate !== undefined && s.gate >= terrainGates.open) || s.isPresent?.() === false;

/** Same body as everywhere else in the world. */
const BODY_RADIUS = 0.42;
const BODY_HEIGHT = 1.9;
/** Climb this much without jumping (stairs, curbs) */
const STEP_UP = 0.35;
/** You can stand with part of your feet over an edge */
const FOOT_RADIUS = BODY_RADIUS * 0.6;

function stripSection(foot: Extract<Footprint, { shape: "strip" }>, z: number) {
  return foot.sectionAt(Math.max(foot.z - foot.d / 2, Math.min(foot.z + foot.d / 2, z)));
}

function overlaps(foot: Footprint, x: number, z: number, radius: number) {
  if (foot.shape === "circle") return Math.hypot(x - foot.x, z - foot.z) < foot.r + radius;
  if (Math.abs(z - foot.z) >= foot.d / 2 + radius) return false;
  if (foot.shape === "box") return Math.abs(x - foot.x) < foot.w / 2 + radius;
  const section = stripSection(foot, z);
  return Math.abs(x - section.x) < section.halfWidth + radius;
}

/**
 * Solids bucketed into a coarse grid, so a query only tests what's nearby
 * instead of every tree on the island. Build once per solid list.
 */
export interface Terrain {
  readonly solids: readonly Solid[];
  readonly cell: number;
  readonly buckets: ReadonlyMap<number, readonly number[]>;
  readonly stepUp: number;
  readonly footRadius: number;
  /** Select between surfaces of the same height when both support a foot. */
  readonly preferGround?: (candidate: Solid, current: Solid, x: number) => boolean;
}

const CELL = 6;
const cellKey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

/** Thin obstacles can allow for the character mesh extending past its movement capsule.
 * Keep their standing surfaces at the physical radius. */
const sidePadding = (foot: Footprint) => foot.shape === "circle" ? foot.sidePadding ?? 0 : 0;

function extent(foot: Footprint) {
  if (foot.shape !== "circle") return { hx: foot.w / 2, hz: foot.d / 2 };
  const outer = foot.r + sidePadding(foot);
  return { hx: outer, hz: outer };
}

export function buildTerrain(solids: readonly Solid[], cell = CELL): Terrain {
  const buckets = new Map<number, number[]>();
  solids.forEach((solid, i) => {
    const { hx, hz } = extent(solid.foot);
    for (let cx = Math.floor((solid.foot.x - hx) / cell); cx <= Math.floor((solid.foot.x + hx) / cell); cx++) {
      for (let cz = Math.floor((solid.foot.z - hz) / cell); cz <= Math.floor((solid.foot.z + hz) / cell); cz++) {
        const key = cellKey(cx, cz);
        const bucket = buckets.get(key);
        if (bucket) bucket.push(i);
        else buckets.set(key, [i]);
      }
    }
  });
  return { solids, cell, buckets, stepUp: STEP_UP, footRadius: FOOT_RADIUS };
}

/** Indices of solids whose cells touch the square (x ± r, z ± r); each listed once. */
const nearbyScratch: number[] = [];
let stamp = 0;
const stamps = new WeakMap<Terrain, Uint32Array>();
function nearby(t: Terrain, x: number, z: number, r: number): readonly number[] {
  let seen = stamps.get(t);
  if (!seen) {
    seen = new Uint32Array(t.solids.length);
    stamps.set(t, seen);
  }
  stamp = (stamp + 1) >>> 0 || 1;
  nearbyScratch.length = 0;
  for (let cx = Math.floor((x - r) / t.cell); cx <= Math.floor((x + r) / t.cell); cx++) {
    for (let cz = Math.floor((z - r) / t.cell); cz <= Math.floor((z + r) / t.cell); cz++) {
      const bucket = t.buckets.get(cellKey(cx, cz));
      if (!bucket) continue;
      for (const i of bucket) {
        if (seen[i] === stamp) continue;
        seen[i] = stamp;
        nearbyScratch.push(i);
      }
    }
  }
  return nearbyScratch;
}

function surface(s: Solid, x: number, z: number) {
  if (!s.stair) return s.top;
  const { dx, dz, rise, run, offset = 0 } = s.stair;
  const along = (x - s.foot.x) * dx + (z - s.foot.z) * dz + offset;
  return s.top + rise * Math.min(0, Math.max(-1, along / run));
}

/** The highest top you could stand on at (x, z) from height y, or null for the base floor. */
export function terrainGround(t: Terrain, x: number, z: number, y: number): { height: number; index: number | null } {
  let height = -Infinity;
  let index: number | null = null;
  for (const i of nearby(t, x, z, t.footRadius)) {
    const s = t.solids[i];
    if (absent(s)) continue;
    if (!overlaps(s.foot, x, z, t.footRadius)) continue;
    const top = surface(s, x, z);
    if (top > y + (s.oneWay ? 0.01 : t.stepUp) || top < height) continue;
    if (top === height && index !== null && !t.preferGround?.(s, t.solids[index], x)) continue;
    height = top;
    index = i;
  }
  return { height, index };
}

const blocks = (s: Solid, x: number, z: number, y: number, stepUp: number) =>
  !absent(s) && !s.oneWay && y + BODY_HEIGHT > s.bottom && surface(s, x, z) > y + stepUp;

/** Would a body at (x, y, z) be inside something it can't step onto? */
export function terrainBlocked(t: Terrain, x: number, z: number, y: number) {
  for (const i of nearby(t, x, z, BODY_RADIUS)) {
    const s = t.solids[i];
    if (blocks(s, x, z, y, t.stepUp) && overlaps(s.foot, x, z, BODY_RADIUS + sidePadding(s.foot))) return true;
  }
  return false;
}

/** Check the camera's near plane against the same solids as the player. */
export function terrainCameraBlocked(
  t: Terrain, x: number, y: number, z: number, radius: number, probe: "eye" | "sightline" = "eye",
) {
  for (const i of nearby(t, x, z, radius)) {
    const s = t.solids[i];
    if (s.bottom > y + radius || s.top < y - radius || absent(s)) continue;
    if (s.cameraContactOnly && probe === "sightline") continue;
    if (overlaps(s.foot, x, z, radius) && surface(s, x, z) > y - radius) return true;
  }
  return false;
}

/** Horizontal clearance with less influence from the floor and overhead trim.
 * The camera can start easing in before a corner reaches the sightline. */
export function terrainCameraClearance(t: Terrain, x: number, y: number, z: number, search: number, dx: number, dz: number, radius: number) {
  let gap = search;
  for (const i of nearby(t, x, z, search)) {
    const s = t.solids[i];
    if (absent(s) || s.bottom - y >= gap || y - s.top >= gap) continue;
    const vertical = Math.max(s.bottom - y, y - surface(s, x, z), 0);
    const f = s.foot;
    const side = f.shape === "strip" ? stripSection(f, z) : null;
    const horizontal = f.shape === "circle"
      ? Math.hypot(x - f.x, z - f.z) - f.r
      : Math.max(Math.abs(x - (side?.x ?? f.x)) - (side?.halfWidth ?? f.w / 2), Math.abs(z - f.z) - f.d / 2);
    // A prop behind the pivot cannot obstruct the camera. Fade its
    // influence out along the arm so passing a lamp does not pump the lens.
    const behind = (x - f.x) * dx + (z - f.z) * dz - (f.shape === "circle"
      ? f.r
      : (Math.abs(dx) * f.w + Math.abs(dz) * f.d) / 2);
    const clearance = Math.max(horizontal, vertical, 3 * vertical - 0.4, 1.4 * behind - 0.08);
    // A nearby higher tread's railing is outside the camera's path.
    // Keep the physical sweep but skip anticipation for these thin solids.
    if (!s.cameraContactOnly || clearance < radius) gap = Math.min(gap, clearance);
  }
  return gap;
}

/** Space above a point on the camera arm before it meets a ceiling or lintel. */
export function cameraHeadroom(t: Terrain, x: number, y: number, z: number, radius: number, rise: number) {
  for (const i of nearby(t, x, z, radius)) {
    const s = t.solids[i];
    const gap = s.bottom - y;
    if (gap <= 0 || gap >= rise + radius || absent(s) || !overlaps(s.foot, x, z, radius)) continue;
    rise = Math.max(0, gap - radius);
  }
  return rise;
}

/** Rising from fromY to toY: the highest feet height before the head hits an underside, or null. */
export function terrainCeiling(t: Terrain, x: number, z: number, fromY: number, toY: number) {
  let limit: number | null = null;
  for (const i of nearby(t, x, z, BODY_RADIUS)) {
    const s = t.solids[i];
    if (s.oneWay || absent(s) || !overlaps(s.foot, x, z, BODY_RADIUS * 0.8 + sidePadding(s.foot))) continue;
    const headroom = s.bottom - BODY_HEIGHT;
    if (headroom >= fromY - 1e-3 && headroom < toY && (limit === null || headroom < limit)) limit = headroom;
  }
  return limit;
}

/**
 * Push a body out of anything it ended up inside, the shortest way out. One
 * solid at a time, re-checking what's nearby after each push (a push can land
 * you against a neighbour), until clear.
 */
export function terrainDepenetrate(t: Terrain, x: number, z: number, y: number) {
  const SKIN = 1e-3;
  for (let push = 0; push < 6; push++) {
    let moved = false;
    for (const i of nearby(t, x, z, BODY_RADIUS)) {
      const s = t.solids[i];
      if (!blocks(s, x, z, y, t.stepUp)) continue;
      const f = s.foot;
      const dx = x - f.x;
      const dz = z - f.z;
      if (f.shape !== "circle") {
        const section = f.shape === "strip" ? stripSection(f, z) : null;
        const across = x - (section?.x ?? f.x);
        const ox = (section?.halfWidth ?? f.w / 2) + BODY_RADIUS - Math.abs(across);
        const oz = f.d / 2 + BODY_RADIUS - Math.abs(dz);
        if (ox <= 0 || oz <= 0) continue;
        if (ox < oz) x += (across >= 0 ? 1 : -1) * (ox + SKIN);
        else z += (dz >= 0 ? 1 : -1) * (oz + SKIN);
      } else {
        const distance = Math.hypot(dx, dz);
        const min = f.r + BODY_RADIUS + sidePadding(f);
        if (distance >= min) continue;
        const nx = distance > 1e-4 ? dx / distance : 0;
        const nz = distance > 1e-4 ? dz / distance : 1;
        x = f.x + nx * (min + SKIN);
        z = f.z + nz * (min + SKIN);
      }
      moved = true;
      break; // the neighbourhood changed: look again from the new spot
    }
    if (!moved) break;
  }
  return { x, z };
}
