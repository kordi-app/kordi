import { isHuntingField } from "./hunting-field";
import { onHallPierDeck } from "./hall-pier-physics";
import { PATHS, TOWER } from "./island";
import { groundAt, type Ground } from "./physics";
import type { RegionDef } from "./regions";
import { seaDistance, waterLevelAt } from "./water";

export type FootMaterial = "grass" | "sand" | "water" | "wood" | "stone" | "metal" | "cloth" | "key";
export interface Footstep {
  material: FootMaterial;
  local: boolean;
  /** This local walking step uses the recorded plaza footsteps. */
  plaza?: boolean;
  landing: boolean;
  volume: number;
  pan: number;
}

const onPlaza = (x: number, z: number) => Math.abs(x) < 34 && z > -9 && z < 15;

export function footMaterial(region: RegionDef, x: number, z: number, ground: Ground): FootMaterial {
  if (ground.midi !== null) return "key";
  if (region.id === "citadel") {
    if (ground.height < .5) return "water";
    if (ground.height === 52 && x < -13) return "grass";
    if (ground.height === 32 && x >= -21 && x < 7) return "wood";
    if (ground.height === 12 && z < -31) return "wood";
    if (ground.height === 38 && z > -20 && x >= 37 && x <= 41) return "cloth";
    return "stone";
  }
  if (region.island) {
    if (onHallPierDeck(x, z)) return "wood";
    if (ground.solid !== null) return ground.height < 0.75 && Math.abs(z) < 2 && x > 35 && x < 60 ? "wood" : "stone";
    const water = waterLevelAt(x, z);
    if (water !== null && ground.height <= Math.max(water, 0) + 0.12) return "water";
    if (seaDistance(x, z) > -6) return "sand";
    if (onPlaza(x, z) || Math.hypot(x - TOWER.x, z - TOWER.z) < 8.6
        || PATHS.some(p => Math.abs(x - p.x) < p.w / 2 && Math.abs(z - p.z) < p.d / 2)) return "stone";
    return "grass";
  }
  if (isHuntingField(region.id)) return "grass";
  if (region.id === "yeoul") {
    return Math.hypot(x,z) < 4.5 || (Math.abs(x) < 1.8 && z > 5 && z < 13) ? "stone" : "grass";
  }
  if (region.id === "lounge") return "wood";
  if (region.id === "musicbox") return ground.solid === null ? "cloth" : "metal";
  if (region.id === "whale") return ground.solid === null ? "water" : "grass";
  if (region.id === "clouds") return "cloth";
  if (region.id === "neon" && ground.height > 0.4) return "metal";
  return "stone";
}

type Point = { x: number; z: number; y?: number };
type Track = { x: number; z: number; y: number; at: number; stride: number; grounded: boolean; sounded: number };
const seeded = (p: Point, now: number, grounded: boolean): Track =>
  ({ x: p.x, z: p.z, y: p.y ?? 0, at: now, stride: 0, grounded, sounded: -Infinity });

/** Returns 2 for a landing, 1 for a stride and 0 for silence. Network repositions never make steps. */
function contact(t: Track, p: Point, now: number, grounded: boolean) {
  const elapsed = now - t.at, distance = Math.hypot(p.x - t.x, p.z - t.z);
  const dy = (p.y ?? 0) - t.y, wasGrounded = t.grounded;
  t.x = p.x; t.z = p.z; t.y = p.y ?? 0; t.at = now; t.grounded = grounded;
  if (elapsed > 0.7 || elapsed < 0 || distance > Math.min(3, 7 * elapsed + 0.45) || Math.abs(dy) > 3) {
    t.stride = 0;
    return 0;
  }
  if (!grounded) { t.stride = 0; return 0; }
  const landing = !wasGrounded && dy <= 0;
  t.stride += distance;
  // One contact every 1.5 units: the same stride naturally quickens on a run.
  if (!landing && t.stride < 1.5) return 0;
  t.stride = landing ? 0 : t.stride % 1.5;
  if (now - t.sounded < 0.18) return 0;
  t.sounded = now;
  return landing ? 2 : 1;
}

const EARSHOT = 14;
// A shaft through the broken deck conducts footsteps to the walkway
// below. Other stacked routes retain the normal 3D hearing distance.
function atBreach(p: Point) {
  return p.x >= -14 && p.x <= -2 && p.z >= -17 && p.z <= -8;
}

export const REMOTE_FOOT_VOICES = 3;
const REMOTE_WINDOW = 0.26;

export function createFootsteps() {
  return { local: null as Track | null, remotes: new Map<string, Track>(), recent: [] as number[] };
}

export function stepFootsteps(state: ReturnType<typeof createFootsteps>, now: number, region: RegionDef,
  own: Point, grounded: boolean, ground: Ground, remotes: ReadonlyMap<string, Point>, play: (hit: Footstep) => void, rightX = 1, rightZ = 0) {
  if (!state.local) state.local = seeded(own, now, grounded);
  const local = contact(state.local, own, now, grounded);
  if (local) {
    const material = footMaterial(region, own.x, own.z, ground);
    const plaza = local === 1 && region.island && material === "stone" && ground.solid === null && onPlaza(own.x, own.z);
    play({ material, local: true, landing: local === 2, ...(plaza ? { plaza: true } : {}),
      volume: local === 2 ? 0.52 : 0.35, pan: 0 });
  }

  const candidates: { distance: number; material: FootMaterial; landing: boolean; lateral: number }[] = [];
  for (const [id, p] of remotes) {
    const dx = p.x - own.x, dz = p.z - own.z;
    const dy = Math.abs((p.y ?? 0) - (own.y ?? 0));
    const throughHull = region.id === "citadel" && dy > 24 && dy < 28 && atBreach(own) && atBreach(p);
    const distance = Math.hypot(dx, dz, throughHull ? dy * .2 : dy);
    if (distance >= EARSHOT) { state.remotes.delete(id); continue; }
    const t = state.remotes.get(id);
    if (t && t.x === p.x && t.z === p.z && t.y === (p.y ?? 0)) continue;
    const under = groundAt(region, p.x, p.z, p.y ?? 0);
    const onGround = p.y === undefined || Math.abs(p.y - under.height) < 0.16;
    if (!t) { state.remotes.set(id, seeded(p, now, onGround)); continue; }
    const hit = contact(t, p, now, onGround);
    if (hit) candidates.push({ distance, material: footMaterial(region, p.x, p.z, under), landing: hit === 2, lateral: dx * rightX + dz * rightZ });
  }
  for (const id of state.remotes.keys()) if (!remotes.has(id)) state.remotes.delete(id);
  while (state.recent.length && now - state.recent[0] >= REMOTE_WINDOW) state.recent.shift();
  // Compare all arrivals in the same packet before spending voices; local footsteps have their own voice.
  if (!candidates.length || state.recent.length >= REMOTE_FOOT_VOICES) return;
  candidates.sort((a, b) => a.distance - b.distance);
  for (const hit of candidates.slice(0, REMOTE_FOOT_VOICES - state.recent.length)) {
    const attenuation = (1 - hit.distance / EARSHOT) ** 1.5;
    play({ material: hit.material, local: false, landing: hit.landing, volume: (hit.landing ? 0.31 : 0.23) * attenuation,
      pan: 0.88 * hit.lateral / Math.max(3, hit.distance) });
    state.recent.push(now);
  }
}
