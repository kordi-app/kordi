import { inSpring, SPRING } from "./engine/summit-water";
import { touchesFishingRock } from "./engine/fishing-rocks";
import type { CastTarget } from "./fishing-target";
import { WORLD_DAY, worldDaylight } from "./world-clock";
import { clearSeaDisc, fishingHabitat, isFishingWater } from "./engine/hall-shore";
import { seaDepth, seaDistance, STREAM_ROCKS } from "./engine/water";
import { FISH, fishPeriod, seasonalFishAt, type Fish, type FishingSite } from "./lib/fishing-catalog";

import { MAX_TRAVEL, routePose, routeRange, swimRoute, type Pursuer, type SwimRoute } from "./swim-route";
export { pursuit } from "./swim-route";
export type Chase = Pursuer;
export type FishShadow = CastTarget & { route?: SwimRoute; chase?: Chase; facing: number; size: number; cellX: number; cellZ: number; key: string };
export const SHADOW_SPACING = 4;
export const SHADOW_COOLDOWN_MS = 48_000;
/** The summit pond shares the stream site, but has its own population. */
export function shadowCooldownMs(site: FishingSite, target?: CastTarget | null) {
  return site === "stream" && target && !inSpring(target) ? 36_000 : SHADOW_COOLDOWN_MS;
}
/** Only cells fished during their current school hour need an override. */
export type Replacements = Readonly<Record<string, { hour: number; generation: number }>>;
// The two perpendicular components are bounded by .94 + .28 and .76 + .20.
const OCEAN_ROAM = 1.56;

export function swimRange(species: Fish, chase?: Chase) {
  return routeRange(species, !!chase);
}
const FADE_EDGE = 14;
export const SHADOW_CACHE_UPDATE = 1.25;
export const SHADOW_CACHE_RADIUS = Math.ceil(FADE_EDGE + SHADOW_CACHE_UPDATE + MAX_TRAVEL);
const OCEAN_PERIOD = 192_000;
export const schoolTime = (at: number) => Math.floor(at / 5000) * 5000;

function mixSeed(seed: number) {
  const mixed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

/** Away from the three transition windows the cached school stays valid. */
export function schoolRevision(at: number) {
  const hour = Math.floor(at / 3_600_000) * 3_600_000;
  const day = Math.floor(at / WORLD_DAY) * WORLD_DAY;
  const boundary = Math.max(hour, at >= day + 17100000 ? day + 17100000 : at >= day + 5400000 ? day + 5400000 : day);
  if (at >= hour + 3300000) return schoolTime(at);
  return hour === boundary ? hour : Math.min(schoolTime(at), boundary + 300000);
}

/** Stagger turnover over the last five minutes of each real hour.
 * At dawn and dusk only departing species change, over the next five minutes. */
export function schoolHour(x: number, z: number, at: number) {
  const slot = mixSeed(Math.imul(x, 31) ^ z) % 60;
  return Math.floor((at + slot * 5000) / 3_600_000);
}

export function residentGeneration(home: FishShadow, at: number, replacements?: Replacements) {
  const entry = replacements?.[home.key];
  return entry && entry.hour === schoolHour(home.cellX, home.cellZ, at) ? entry.generation : 0;
}

// The pond has just three homes. Space them a third of a turn apart on the
// weighted table, then shift their replacements half a turn. Each pair of
// generations samples six evenly spaced points with a fresh random rotation.
// Mirror HarborSchools.springRoll. A neighbour's catch never moves this fish.
function springRoll(home: CastTarget, hourSeed: number, generation: number) {
  const slot = home.z < SPRING.z ? 0 : home.x < SPRING.x ? 1 : 2;
  const rotation = mixSeed(hourSeed ^ Math.imul(generation >>> 1, 0x7f4a7c15)) / 0x1_0000_0000;
  return (rotation + slot / 3 + (generation & 1) * .5) % 1;
}

/** A cell's first draw stays identical to the shared school. Later draws use the same weights. */
export function shadowSpecies(site: FishingSite, shadow: Pick<FishShadow, "cellX" | "cellZ">, at: number, generation = 0): Fish {
  const hour = schoolHour(shadow.cellX, shadow.cellZ, at);
  const salt = site === "front" ? 0x27d4eb2d : site === "north" ? 0x165667b1 : 0x85ebca77;
  const hourSeed = Math.imul(hour, 0x94d049bb) ^ salt;
  const home = shadowAtCell(shadow.cellX, shadow.cellZ);
  let habitat: string | undefined;
  if (home && site === "stream") {
    if (inSpring(home)) habitat = "spring";
    else if (STREAM_ROCKS.some(r => Math.hypot(home.x - r.x, home.z - r.z) <= r.r + 2.3)) habitat = "rocks";
  } else if (home) {
    const bed = fishingHabitat(false, home);
    if (bed !== "open") habitat = bed;
  }
  const roll = home && habitat === "spring" ? springRoll(home, hourSeed, generation)
    : mixSeed(Math.imul(shadow.cellX, 0x632be5ab) ^ Math.imul(shadow.cellZ, 0x9e3779b1)
      ^ hourSeed ^ Math.imul(generation, 0x7f4a7c15)) / 0x1_0000_0000;
  const shore = home && site !== "stream" ? seaDistance(home.x, home.z) : 0;
  const depth = home && shore > 0 ? seaDepth(home.x, home.z, shore) : 0;
  const draw = (time: number) => seasonalFishAt(site, roll, time, habitat, shore, depth);
  const start = hour * 3_600_000;
  const resident = draw(start);
  const arrival = at - (1 + mixSeed(shadow.cellX ^ Math.imul(shadow.cellZ, 31)) % 60) * 5000;
  return fishPeriod(resident) !== "any" && arrival > start && worldDaylight(start) !== worldDaylight(arrival)
    ? draw(arrival) : resident;
}

export function shadowCell(key: string) {
  const [cellX, cellZ] = key.split(":").map(Number);
  return { cellX, cellZ };
}

/** A bait visitor gets its own stable silhouette even if the local school was empty. */
export function baitSpecies(site: FishingSite, target: CastTarget, at: number): Fish {
  return shadowSpecies(site, {
    cellX: Math.floor(target.x / SHADOW_SPACING) + 7919,
    cellZ: Math.floor(target.z / SHADOW_SPACING) + 104729,
  }, at);
}

/** Silhouettes hint at species without spelling out the answer. Scale is in marker mesh units. */
export type ShadowProfile = readonly [shape: number, scale: number];
export const SHADOW_PROFILES: Readonly<Record<Fish, ShadowProfile>> = {
  smelt: [1, .77], wrasse: [0, 1.0], amberjack: [1, 1.24], cod: [0, 1.18], halibut: [3, 1.29],
  wolffish: [1, 1.33], herring: [1, .87], rockfish: [2, 1.04], dogfish: [6, 1.58], monkfish: [0, 1.52],
  sardine: [1, .68], mackerel: [1, 1.05], haddock: [0, 1.22], redSnapper: [0, 1.35], atlanticSalmon: [1, 1.48],
  seaRobin: [3, 1.19], bluefinTuna: [6, 1.82], swordfish: [9, 2.14], oarfish: [7, 2.33], coelacanth: [0, 1.91],
  clownfish: [0, .79], butterflyfish: [0, .98], seahorse: [4, 1.05], lionfish: [2, 1.18], stingray: [10, 1.93],
  pufferfish: [0, 1.18], flyingfish: [3, 1.02], needlefish: [1, 1.16], parrotfish: [0, 1.35], blueTang: [0, 1.12],
  goby: [1, .74], royalGramma: [0, .82], triggerfish: [0, 1.17], morayEel: [7, 1.60], mahiMahi: [1, 1.68],
  oceanSunfish: [0, 2.10], hammerhead: [8, 2.62], mantaRay: [11, 2.50], sailfish: [9, 2.22], whaleShark: [6, 2.63],
  crucian: [0, 0.99],
  bitterling: [1, 0.64],
  catfish: [7, 1.31],
  mandarinFish: [2, 1.09],
  arcticChar: [1, 1.24],
  pollock: [0, 1.17],
  moorishIdol: [2, 0.96],
  cardinalfish: [1, 0.76],
  stripedShiner: [1, 0.75],
  darkChub: [1, 0.82],
  ayu: [1, 0.95],
  lenok: [1, 1.24],
  cherrySalmon: [1, 1.04],
  carp: [0, 1.33],
  koi: [0, 1.26],
  grassCarp: [1, 1.42],
  silverCarp: [0, 1.35],
  loach: [7, 0.83],
  spinedLoach: [1, 0.72],
  gudgeon: [1, 0.86],
  perch: [2, 1.12],
  bluegill: [0, 0.87],
  bass: [2, 1.21],
  snakehead: [7, 1.38],
  riverEel: [7, 1.34],
  bullhead: [7, 0.96],
  icefish: [1, 0.63],
  shiner: [1, 0.67],
  capelin: [1, 0.76],
  atkaMackerel: [2, 1.15],
  sablefish: [1, 1.38],
  lumpfish: [0, 1.02],
  bonito: [1, 1.44],
  yellowTang: [0, 0.93],
  emperorAngel: [0, 1.13],
  sergeantMajor: [0, 0.81],
  squirrelfish: [2, 0.98],
  barracuda: [1, 1.65],
  minnow: [1, .70], trout: [1, 1.27], bellTrout: [1, 1.27], crayfish: [5, .88],
};

/** Body motion is cosmetic. The server still sees the original school position and bearing. */
export const SWIM_STYLE = { cruise: 0, dart: 1, sweep: 2, slither: 3, ray: 4, hover: 5, surge: 6 } as const;

export function shadowSwimStyle([form, size]: ShadowProfile) {
  if (form >= 10) return SWIM_STYLE.ray;
  if (form === 7) return SWIM_STYLE.slither;
  if (form === 8 || (form === 6 && (size < 1.65 || size > 2))) return SWIM_STYLE.sweep;
  if (form === 9 || form === 6) return SWIM_STYLE.surge;
  if (form === 4 || form === 5) return SWIM_STYLE.hover;
  return size <= 1.1 ? SWIM_STYLE.dart : SWIM_STYLE.cruise;
}

/** The lattice is just an index. A stable seed scatters the fish within it and leaves holes. */
export function shadowAtCell(x: number, z: number): FishShadow | null {
  const seed = mixSeed(Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77));
  if ((seed & 255) < 42) return null;
  const offset = (shift: number) => (((seed >>> shift) & 255) / 255 - .5) * 2.7;
  return {
    x: x * SHADOW_SPACING + 2 + offset(8),
    // Same cell key and hourly draws as HarborSchools.cell, clear of the north rim.
    z: x === -20 && z === -14 ? SPRING.northHomeZ : z * SHADOW_SPACING + 2 + offset(16),
    facing: ((seed >>> 24) & 31) * Math.PI / 16,
    size: .72 + ((seed >>> 29) & 7) * .095,
    key: `${x}:${z}`, cellX: x, cellZ: z,
  };
}

export function shadowsNear(point: CastTarget, distance: number, water: (p: CastTarget) => boolean) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(distance) || distance < 0 || distance > SHADOW_CACHE_RADIUS
    || Math.abs(point.x) > 500 || Math.abs(point.z) > 500) return [];
  const shadows: FishShadow[] = [];
  for (let x = Math.floor((point.x - distance) / SHADOW_SPACING); x <= Math.floor((point.x + distance) / SHADOW_SPACING); x++) {
    for (let z = Math.floor((point.z - distance) / SHADOW_SPACING); z <= Math.floor((point.z + distance) / SHADOW_SPACING); z++) {
      const shadow = shadowAtCell(x, z);
      if (shadow && Math.hypot(shadow.x - point.x, shadow.z - point.z) <= distance && water(shadow)) shadows.push(shadow);
    }
  }
  return shadows;
}

type Water = (p: CastTarget) => boolean;

/** Shore distance follows the sea shader's depth gradient. The creek has its own bed. */
export function swimmingWater(water: Water, minShore: number, radius: number): Water {
  return p => water(p) && (!minShore || seaDistance(p.x, p.z) >= minShore) && !touchesFishingRock(p, radius);
}

/** Check adjacent territories independently of the camera's cache. Both sides use
 * the hunter's phase so the school fans out just after the lunge starts. */
function chaseFor(site: FishingSite, home: FishShadow, species: Fish, at: number, water: Water, replacements?: Replacements) {
  const role = FISH[species].role;
  if (site === "stream" || (role !== "school" && role !== "hunter")) return;
  const fleeing = role === "school";
  let best = 5.6, chase: Chase | undefined;
  for (const [dx, dz] of [[-1, 0], [0, -1], [0, 1], [1, 0]]) {
    const other = shadowAtCell(home.cellX + dx, home.cellZ + dz);
    if (!other || !water(other)) continue;
    const x = other.x - home.x, z = other.z - home.z, d = Math.hypot(x, z);
    if (d >= best) continue;
    const id = shadowSpecies(site, other, at, residentGeneration(other, at, replacements));
    const profile = FISH[id];
    if (profile.role !== (fleeing ? "hunter" : "school") || seaDistance(other.x, other.z) < profile.minShore || touchesFishingRock(other, profile.rockRadius)) continue;
    if (![.25, .5, .75].every(t => water({ x: home.x + t*x, z: home.z + t*z }))) continue;
    const hunter = fleeing ? other : home;
    chase = { other: swimRoute(other, id, routeSeed(other), swimmingWater(water, profile.minShore, profile.rockRadius)), phase: hunter.cellX*31 + hunter.cellZ, fleeing };
    best = d;
  }
  return chase;
}

function routeSeed(home: FishShadow) {
  return mixSeed(Math.imul(home.cellX, 0x632be5ab) ^ Math.imul(home.cellZ, 0x9e3779b1));
}

/** Leave unsuitable cells empty. Rerolling would change the hourly school. */
export function schoolNear(site: FishingSite, point: CastTarget, distance: number, at: number, water: Water,
  include?: (home: FishShadow, species: Fish) => boolean, replacements?: Replacements) {
  return shadowsNear(point, distance, water).flatMap(home => {
    const generation = residentGeneration(home, at, replacements);
    const species = shadowSpecies(site, home, at, generation);
    if (include && !include(home, species)) return [];
    const swim = swimmingWater(water, FISH[species].minShore, FISH[species].rockRadius);
    return swim(home) ? [{ ...home, species, generation, route: swimRoute(home, species, routeSeed(home), swim),
      water: swim, chase: chaseFor(site, home, species, at, water, replacements) }] : [];
  });
}

/** Only the rendered school has a fixed water predicate and enough frames to amortize this check. */
export function visibleSchool(site: FishingSite, point: CastTarget, at: number, cull = false, replacements?: Replacements) {
  const creek = site === "stream";
  const school = schoolNear(site, point, SHADOW_CACHE_RADIUS, at, p => isFishingWater(creek, p),
    cull ? (home, fish) => Math.hypot(home.x-point.x, home.z-point.z) <=
      FADE_EDGE + SHADOW_CACHE_UPDATE + routeRange(fish, true) + (FISH[fish].role === "school" ? 3.5 : 0) : undefined,
    replacements);
  if (!creek) {
    for (const fish of school) {
      const { minShore, rockRadius } = FISH[fish.species];
      const radius = swimRange(fish.species, fish.chase);
      if (!clearSeaDisc(fish, radius, minShore, rockRadius)) continue;
      const check = fish.water;
      // Followers and startled fish can swim farther than the regular route.
      fish.water = p => (p.x - fish.x) ** 2 + (p.z - fish.z) ** 2 <= radius * radius || check(p);
    }
  }
  return school;
}

const fadeProgress = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Fish fade entirely before a far-away cell leaves the renderer's cache. */
export function shadowOpacity(distance: number) {
  return 1 - fadeProgress((distance - 8) / (FADE_EDGE - 8));
}

export function shadowCooldownOpacity(until: number | undefined, now: number) {
  // The lure handles the departing fish. The next resident only fades in after the rest.
  return until === undefined ? 1 : fadeProgress((now - until) / 800);
}

export function shadowReleaseOpacity(caught: boolean, elapsed: number) {
  return caught ? 0 : 1 - fadeProgress((elapsed - 120) / 1030);
}

export type ShadowPose = CastTarget & { facing: number };

/** Softly varied, deterministic open-water routes. Java uses the same path at cast time. */
export function oceanShadowPose(home: FishShadow & { species?: Fish }, now: number, water: (point: CastTarget) => boolean, out: ShadowPose) {
  if (home.route) return routePose(home.route, now, home.chase, water, out);
  const seed = routeSeed(home);
  const w = ((now % OCEAN_PERIOD + OCEAN_PERIOD) % OCEAN_PERIOD) / OCEAN_PERIOD * Math.PI * 2;
  const start = ((seed >>> 8) & 255) / 255 * Math.PI * 2;
  // Integer frequencies keep the loop continuous at the period boundary.
  const profile = home.species && FISH[home.species];
  const beats = profile?.beats ?? 0, roam = profile?.roam ?? 1;
  const du = 8 + beats + (seed & 7), dv = 13 + beats + ((seed >>> 4) & 3), dt = 10 + beats + ((seed >>> 18) & 7);
  const u = w * du + start, v = w * dv + start * 1.7, t = w * dt - start;
  const along = .94 * Math.sin(u) + .28 * Math.sin(v);
  const across = .76 * Math.sin(t) + .20 * Math.cos(v);
  const s = Math.sin(home.facing), c = Math.cos(home.facing);
  const dx = roam * (s * along + c * across);
  const dz = roam * (c * along - s * across);
  // Check the path as well as the destination so a lunge cannot cross a narrow rock.
  for (let step = 1; step <= 4; step++) {
    out.x = home.x + dx * step / 4;
    out.z = home.z + dz * step / 4;
    if (water(out)) continue;
    let lo = (step - 1) / 4, hi = step / 4;
    for (let i = 0; i < 5; i++) {
      const part = (lo + hi) * .5;
      out.x = home.x + dx * part;
      out.z = home.z + dz * part;
      if (water(out)) lo = part;
      else hi = part;
    }
    out.x = home.x + dx * lo;
    out.z = home.z + dz * lo;
    break;
  }
  const forward = .94 * du * Math.cos(u) + .28 * dv * Math.cos(v);
  const sideways = .76 * dt * Math.cos(t) - .20 * dv * Math.sin(v);
  out.facing = Math.atan2(s * forward + c * sideways, c * forward - s * sideways);
  return out;
}

export function shadowForCast(point: CastTarget, water: (p: CastTarget) => boolean, options?: {
  bait?: boolean; shy?: Readonly<Record<string, number>>; now?: number; ocean?: boolean;
}) {
  if (!water(point)) return undefined;
  const radius = options?.bait ? 3.35 : 2.55;
  const now = options?.now ?? 0;
  let nearest: FishShadow | undefined, best = radius;
  const scratch = { x: 0, z: 0, facing: 0 };
  for (const home of shadowsNear(point, radius + (options?.ocean ? OCEAN_ROAM : 0), water)) {
    if ((options?.shy?.[home.key] ?? -Infinity) > now) continue;
    const pose = options?.ocean ? oceanShadowPose(home, now, water, scratch) : home;
    const dx = point.x - pose.x, dz = point.z - pose.z;
    const reach = Math.hypot(dx, dz);
    const forward = dx * Math.sin(pose.facing) + dz * Math.cos(pose.facing);
    if (reach <= best && (!nearest || reach < best)
        && (options?.bait || reach <= .56 || forward >= Math.max(.10, reach * .20))) {
      nearest = { ...home, x: pose.x, z: pose.z, facing: pose.facing };
      best = reach;
    }
  }
  return nearest;
}
