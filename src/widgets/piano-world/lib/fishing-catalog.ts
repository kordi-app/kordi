import { worldHour } from "../world-clock";
import encounters from "./fishing-encounters.json";

/** Each shore has its own catch table. Weights apply within that shore only. */
const northFish = [
  "smelt", "wrasse", "amberjack", "cod", "halibut", "wolffish",
  "herring", "rockfish", "dogfish", "monkfish", "sardine", "mackerel",
  "haddock", "redSnapper", "atlanticSalmon", "seaRobin", "bluefinTuna", "swordfish",
  "arcticChar", "pollock",
  "capelin", "atkaMackerel", "sablefish", "lumpfish", "bonito",
  "oarfish", "coelacanth",
] as const;
const southFish = [
  "clownfish", "butterflyfish", "seahorse", "lionfish", "stingray", "pufferfish",
  "flyingfish", "needlefish", "parrotfish", "blueTang", "goby", "royalGramma",
  "triggerfish", "morayEel", "mahiMahi", "oceanSunfish", "hammerhead", "mantaRay",
  "moorishIdol", "cardinalfish",
  "yellowTang", "emperorAngel", "sergeantMajor", "squirrelfish", "barracuda",
  "sailfish", "whaleShark",
] as const;

const streamFish = [
  "minnow", "crucian", "bitterling", "catfish", "mandarinFish",
  "stripedShiner", "darkChub", "ayu", "lenok", "cherrySalmon",
  "carp", "koi", "grassCarp", "silverCarp", "loach",
  "spinedLoach", "gudgeon", "perch", "bluegill", "bass",
  "snakehead", "riverEel", "bullhead", "icefish", "shiner",
  "trout", "crayfish",
] as const;

export type StreamFish = typeof streamFish[number] | "bellTrout";
export type NorthFish = typeof northFish[number];
export type SouthFish = typeof southFish[number];
export type Fish = NorthFish | SouthFish | StreamFish;
export type FishingSite = "north" | "front" | "stream";
export const FISH = encounters.species;
export const FISH_BY_SITE = {
  north: [...northFish],
  front: [...southFish],
  stream: [...streamFish],
};
/** The upper pond has its own draw. Its exclusive fish belongs in the freshwater
 * collection but never participates in the xylophone creek's draw. */
export const SPRING_FISH = ["trout", "lenok", "bellTrout"] as const;
export const COLLECTION_BY_SITE = { ...FISH_BY_SITE, stream: [...streamFish, "bellTrout"] as StreamFish[] };
export const SPECIES: readonly Fish[] = [...FISH_BY_SITE.north, ...FISH_BY_SITE.front, ...COLLECTION_BY_SITE.stream];

export const REEL_WINDOW = { standard: 1100, upgraded: 1900 };

/** Landing a rare fish is about reacting to the bite, not a second random failure. */
export function fishReelWindow(fish: Fish | undefined, upgraded: boolean) {
  const window = fish ? encounters.species[fish].legacyWindow : REEL_WINDOW.standard;
  return window + (upgraded ? 800 : 0);
}

function localChances(ids: readonly Fish[]) {
  const weights = ids.map((id) => encounters.species[id].weight);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return ids.map((id, i) => [id, weights[i] / total] as const);
}

export const CATCH_CHANCE = Object.fromEntries([
  ...localChances(FISH_BY_SITE.north),
  ...localChances(FISH_BY_SITE.front),
  ...localChances(FISH_BY_SITE.stream),
  localChances(SPRING_FISH)[2],
]) as Readonly<Record<Fish, number>>;

export function fishAt(site: FishingSite, roll: number): Fish {
  const choices = FISH_BY_SITE[site];
  let ticket = roll;
  for (const fish of choices) {
    ticket -= CATCH_CHANCE[fish];
    if (ticket < 0) return fish;
  }
  return choices[choices.length - 1];
}

const KST_OFFSET = 9 * 3_600_000;
export const fishingDay = (now: number) => Math.floor((now + KST_OFFSET) / 86_400_000);
export const fishingHour = worldHour;
const dayFish = new Set<Fish>([
  "stripedShiner", "ayu", "cherrySalmon", "koi", "grassCarp", "perch", "bluegill", "atkaMackerel", "bonito", "yellowTang", "emperorAngel",
  "bitterling", "arcticChar", "moorishIdol",
  "wrasse", "amberjack", "clownfish", "butterflyfish", "flyingfish", "blueTang",
  "mackerel", "redSnapper", "bluefinTuna", "swordfish", "royalGramma", "mahiMahi",
  "oceanSunfish", "mantaRay", "sailfish", "whaleShark",
]);
const nightFish = new Set<Fish>([
  "loach", "snakehead", "riverEel", "bullhead", "sablefish", "squirrelfish",
  "catfish", "cardinalfish",
  "wolffish", "dogfish", "monkfish", "lionfish", "needlefish", "crayfish",
  "seaRobin", "oarfish", "coelacanth", "morayEel", "hammerhead",
]);
const coolSeason = new Set<Fish>([
  "lenok", "cherrySalmon", "icefish", "capelin", "atkaMackerel", "sablefish", "lumpfish",
  "arcticChar", "pollock",
  "smelt", "cod", "halibut", "herring", "trout", "sardine", "mackerel",
  "haddock", "atlanticSalmon", "bluefinTuna", "oarfish", "coelacanth",
]);

export function fishPeriod(fish: Fish) {
  return dayFish.has(fish) ? "day" : nightFish.has(fish) ? "night" : "any";
}

export function daytimeFishing(now: number) {
  const hour = fishingHour(now);
  return hour >= 6 && hour < 19;
}

export function catchWeight(fish: Fish, now: number) {
  const period = fishPeriod(fish);
  if (period !== "any" && (period === "day") !== daytimeFishing(now)) return 0;
  const month = new Date(now + KST_OFFSET).getUTCMonth() + 1;
  const cool = month >= 10 || month <= 3;
  return encounters.species[fish].weight * (cool === coolSeason.has(fish) ? 1.08 : 1);
}

export function springFishAt(roll: number, now: number): Fish {
  let ticket = roll * SPRING_FISH.reduce((sum, id) => sum + catchWeight(id, now), 0);
  for (const id of SPRING_FISH) {
    ticket -= catchWeight(id, now);
    if (ticket < 0) return id;
  }
  return SPRING_FISH[SPRING_FISH.length - 1];
}

// Oceanic fish remain common beyond the shelf. Keep a few coastal visitors.
function offshoreAffinity(minShore: number, bed: string) {
  if (minShore >= 5.5) return 3.5;
  if (bed === "open" && minShore >= 2.5) return 1;
  return minShore >= 3.5 ? .45 : .08;
}

// Apply depth only when drawing a resident. Mirror HarborCatalog.seasonalAt.
export function seasonalFishAt(site: FishingSite, roll: number, now: number, habitat?: string, shoreDistance = 0, depth = shoreDistance): Fish {
  if (site === "stream" && habitat === "spring") return springFishAt(roll, now);
  const shallow = site !== "stream" && depth > 0 ? Math.max(0, 3 - depth) : 0;
  const offshore = site !== "stream" ? Math.min(1, Math.max(0, (depth - 9) / 7)) : 0;
  const localWeight = (id: Fish, weight: number) => {
    if (habitat === "rocks" && id === "crayfish") return weight * 3;
    const { minShore, habitat: bed } = FISH[id];
    if (habitat === bed && shoreDistance >= minShore) weight *= 2;
    if (shallow && minShore <= 2.5) weight *= 1 + shallow;
    if (!offshore) return weight;
    return weight * (1 + offshore * (offshoreAffinity(minShore, bed) - 1));
  };
  const fish = FISH_BY_SITE[site].filter(id => catchWeight(id, now) > 0);
  const weight = (id: Fish) => localWeight(id, catchWeight(id, now));
  let ticket = roll * fish.reduce((sum, id) => sum + weight(id), 0);
  for (const id of fish) {
    ticket -= weight(id);
    if (ticket < 0) return id;
  }
  return fish[fish.length - 1];
}
