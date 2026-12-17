import { specimen } from "./fish-record";
import { feedingFactor } from "../world-clock";
import type { CastTarget } from "../fishing-target";
import { SCAN_RADIUS, routeRange } from "../swim-route";
import { oceanShadowPose, schoolNear, schoolTime, swimRange, type Replacements } from "../fishing-water";
import type { Fish, FishingSite } from "./fishing-catalog";
import catalog from "./fishing-encounters.json";

export const ENCOUNTER_VERSION = catalog.version;
export const SPLASH_MS = catalog.splashMs;
export const SEARCH_MS = catalog.searchMs;
export const LONG_FISH_MM = 600;
const SEARCH_END = SPLASH_MS + SEARCH_MS;

export const FOODS = ["basic", "insect", "bottom", "minnow", "plankton"] as const;
export type FishingHabitat = "riffle" | "open" | "sand" | "reef";
export type FishingFood = typeof FOODS[number];
export const isFishingFood = (value: unknown): value is FishingFood => FOODS.some(food => food === value);
export const fishBehavior = (fish: Fish) => catalog.species[fish].behavior;
export const reelRange = (fish: Fish) => catalog.behaviors[catalog.species[fish].behavior as keyof typeof catalog.behaviors];
export const fishGrade = (fish: Fish) => catalog.species[fish].grade;
export type Encounter = {
  /** Frozen when the float attracts a fish, including across reloads and hour changes. */
  generation?: number;
  version: number;
  food: FishingFood;
  baited?: boolean;
  fish?: Fish | null;
  /** Older saved casts may still carry "observe". Reel them like any other bite. */
  outcome: "searching" | "empty" | "bite" | "stolen" | "observe";
  notice: number;
  arrival: number;
  frightened?: string[];
  via?: CastTarget | null;
  taps: number[]; // milliseconds before the decisive signal
};
type Water = (p: CastTarget) => boolean;
type Candidate = { fish: Fish; key: string; generation: number; from: CastTarget; facing: number; via?: CastTarget; distance: number; travel: number; notice: number };
const distance = (a: CastTarget, b: CastTarget) => Math.hypot(a.x - b.x, a.z - b.z);

// Match FishingEncounters.approachMs. Budget the turn only after selection:
// turning speed must never change the winner or disqualify a reachable fish.
export function approachMs(mm: number, travel: number, from: CastTarget, facing: number, target: CastTarget, via?: CastTarget) {
  if (mm < LONG_FISH_MM) return travel;
  const bearing = (a: CastTarget, b: CastTarget) => Math.atan2(b.x - a.x, b.z - a.z);
  const turn = (angle: number) => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const first = bearing(from, via ?? target);
  const radians = turn(first - facing) + (via ? turn(bearing(via, target) - first) : 0);
  // Body length levels off for the largest silhouettes. A close cast also
  // needs braking space when the float is already inside the snout.
  const metres = Math.min(4, mm / 1000);
  const steering = Math.sqrt(metres) * (500 + 620 * radians);
  const braking = 900 * (.7 * metres - distance(via ?? from, target));
  return Math.max(travel, Math.round(steering), Math.round(braking));
}

function clearSegment(a: CastTarget, b: CastTarget, water: Water) {
  const steps = Math.ceil(distance(a, b) / .25);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!water({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
  }
  return true;
}

function path(from: CastTarget, to: CastTarget, water: Water) {
  const direct = distance(from, to);
  if (clearSegment(from, to, water)) return { distance: direct };
  for (const bend of [.3, -.3]) {
    const via = { x: (from.x + to.x) / 2 - (to.z - from.z) * bend, z: (from.z + to.z) / 2 + (to.x - from.x) * bend };
    if (clearSegment(from, via, water) && clearSegment(via, to, water)) return { distance: distance(from, via) + distance(via, to), via };
  }
}

export function planEncounter(site: FishingSite, target: CastTarget, at: number, food: FishingFood, bait: boolean,
  shy: Readonly<Record<string, number>>, streak: number, upgraded: boolean, water: Water, random: () => number,
  habitat: FishingHabitat = site === "stream" ? "riffle" : "open", settled = false, replacements?: Replacements) {
  const frightened: string[] = [];
  let winner: Candidate | undefined;
  const school = schoolTime(at);
  const feedingRadius = (id: Fish) => catalog.species[id].radius * (bait ? 1.25 : 1)
    * feedingFactor(id, catalog.species[id].food, at);
  // Discard unreachable homes before surveying their routes or consuming RNG.
  const candidates = schoolNear(site, target, SCAN_RADIUS, school, water, (home, id) =>
    (shy[home.key] ?? 0) <= at && distance(home, target) <= feedingRadius(id) + routeRange(id, true), replacements);
  for (const home of candidates) {
    const fish = home.species;
    const profile = catalog.species[fish];
    const affinity = food === "basic" ? 1 : profile.food === food ? (habitat === profile.habitat ? 1.22 : 1.10) : .45;
    const radius = feedingRadius(fish);
    const threshold = random(), startled = random() < profile.spook;
    const speed = profile.speed * (.9 + .2 * random());
    // The splash can scare fish immediately. A feeding turn takes longer for wary fish.
    const pose = { x: 0, z: 0, facing: 0 };
    if (!settled && startled && distance(oceanShadowPose(home, at + SPLASH_MS, home.water, pose), target) < .6) {
      frightened.push(home.key);
      continue;
    }
    if (!home.water(target)) continue;
    const reaction = Math.round(300 + 600 * profile.spook + 450 * random());
    // Keep all random draws above this bound so seeded client/server encounters stay aligned.
    if (distance(home, target) > radius + swimRange(fish, home.chase)) continue;
    for (let notice = SPLASH_MS + reaction; notice <= SEARCH_END && (!winner || notice <= winner.notice); notice += 300) {
      oceanShadowPose(home, at + notice - reaction, home.water, pose);
      const dx = target.x - pose.x, dz = target.z - pose.z, reach = Math.hypot(dx, dz);
      const front = dx * Math.sin(pose.facing) + dz * Math.cos(pose.facing) >= 0;
      const ratio = reach / (front ? radius : radius / 2);
      if (ratio > 1 || threshold >= Math.min(.99, (.95 - 1.2 * Math.max(0, ratio - .5)) * affinity * (front ? 1 : .5))) continue;
      // Keep swimming during the reaction, then turn from the live pose, never the sighting point.
      if (!path(pose, target, home.water)) continue;
      oceanShadowPose(home, at + notice, home.water, pose);
      if (distance(pose, target) > radius) continue;
      const route = path(pose, target, home.water);
      if (!route) continue;
      const travel = Math.max(300, Math.round(1000 * route.distance / speed));
      if (travel > 4000) continue;
      if (!winner || notice < winner.notice || travel < winner.travel || (travel === winner.travel && home.key < winner.key))
        winner = { ...route, fish, key: home.key, generation: home.generation, from: { x: pose.x, z: pose.z }, facing: pose.facing, notice, travel };
      break;
    }
  }
  if (!winner) {
    const encounter: Encounter = { version: catalog.version, frightened, food, outcome: "empty", notice: SEARCH_END, arrival: SEARCH_END, taps: [] };
    return { encounter, bite: at + SEARCH_END, end: at + SEARCH_END, dry: true, school };
  }
  const style = catalog.species[winner.fish].behavior as keyof typeof catalog.behaviors;
  const rule = catalog.behaviors[style];
  const range = (lo: number, hi: number) => Math.round(lo + (hi - lo) * (random() + random()) / 2);
  const { mm } = specimen(winner.fish, winner.key, school, winner.generation);
  const arrival = winner.notice + approachMs(mm, winner.travel, winner.from, winner.facing, target, winner.via);
  const pause = range(rule.pauseMin, rule.pauseMax);
  const bite = at + arrival + pause;
  const stolen = streak < 2 && random() < rule.steal && food !== catalog.species[winner.fish].food;
  const count = Math.min(Math.max(1, Math.floor(pause / 220)), Math.max(catalog.species[winner.fish].minTaps, stolen ? 1 : 0, range(rule.tapsMin, rule.tapsMax)));
  const taps = Array.from({ length: count }, (_, i) => Math.round(pause / 2 + ((count - 1) / 2 - i) * Math.max(220, pause / (count + 1))));
  const encounter: Encounter = { version: catalog.version, frightened, food, fish: winner.fish, generation: winner.generation,
    outcome: stolen ? "stolen" : "bite",
    notice: winner.notice, arrival, via: winner.via, taps };
  const end = bite + (stolen ? 0 : range(rule.windowMin, rule.windowMax) + (upgraded ? 800 : 0));
  return { encounter, fish: winner.fish, shadow: winner.key, school, lure: winner.from, dry: false, bite, end };
}
