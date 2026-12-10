/** Each shore has its own catch table. Weights apply within that shore only. */
const northFish = {
  smelt: { price: 6 },
  wrasse: { price: 10 },
  amberjack: { price: 16 },
  cod: { price: 9 },
  halibut: { price: 17 },
  wolffish: { price: 22 },
  herring: { price: 5 },
  rockfish: { price: 12 },
  dogfish: { price: 23 },
  monkfish: { price: 28 },
  sardine: { price: 5 },
  mackerel: { price: 11 },
  haddock: { price: 14 },
  redSnapper: { price: 19 },
  atlanticSalmon: { price: 24 },
  seaRobin: { price: 27 },
  bluefinTuna: { price: 36 },
  swordfish: { price: 45 },
  oarfish: { price: 55 },
  coelacanth: { price: 68 },
} as const;
const southFish = {
  clownfish: { price: 7 },
  butterflyfish: { price: 10 },
  seahorse: { price: 17 },
  lionfish: { price: 21 },
  stingray: { price: 25 },
  pufferfish: { price: 11 },
  flyingfish: { price: 13 },
  needlefish: { price: 8 },
  parrotfish: { price: 16 },
  blueTang: { price: 18 },
  goby: { price: 6 },
  royalGramma: { price: 12 },
  triggerfish: { price: 18 },
  morayEel: { price: 28 },
  mahiMahi: { price: 33 },
  oceanSunfish: { price: 40 },
  hammerhead: { price: 47 },
  mantaRay: { price: 54 },
  sailfish: { price: 59 },
  whaleShark: { price: 68 },
} as const;

const streamFish = { minnow: { price: 5 }, trout: { price: 14 }, crayfish: { price: 19 } } as const;

export type StreamFish = keyof typeof streamFish;
export type NorthFish = keyof typeof northFish;
export type SouthFish = keyof typeof southFish;
export type Fish = NorthFish | SouthFish | StreamFish;
export type FishingSite = "north" | "front" | "stream";
export const FISH = { ...northFish, ...southFish, ...streamFish };
export const FISH_BY_SITE = {
  north: Object.keys(northFish) as NorthFish[],
  front: Object.keys(southFish) as SouthFish[],
  stream: Object.keys(streamFish) as StreamFish[],
};
export const SPECIES: readonly Fish[] = [...FISH_BY_SITE.north, ...FISH_BY_SITE.front, ...FISH_BY_SITE.stream];

/** Rare catches pay more, but the top of the price curve softens so those fish still appear.
 * Keep the curve, species order and clock bonuses in sync with HarborCatalog on the API. */
const priceWeight = (price: number) => 0.9 ** Math.min(30, price) * 0.95 ** Math.max(0, price - 30);

export const REEL_WINDOW = { standard: 1100, upgraded: 1900 };

/** Landing a rare fish is about reacting to the bite, not a second random failure. */
export function fishReelWindow(fish: Fish | undefined, upgraded: boolean) {
  const price = fish ? FISH[fish].price : 0;
  const shave = price >= 58 ? 320 : price >= 42 ? 240 : price >= 31 ? 150 : price >= 24 ? 70 : 0;
  return (upgraded ? REEL_WINDOW.upgraded : REEL_WINDOW.standard) - shave;
}

function localChances(ids: readonly Fish[]) {
  const weights = ids.map((id) => priceWeight(FISH[id].price));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return ids.map((id, i) => [id, weights[i] / total] as const);
}

export const CATCH_CHANCE = Object.fromEntries([
  ...localChances(FISH_BY_SITE.north),
  ...localChances(FISH_BY_SITE.front),
  ...localChances(FISH_BY_SITE.stream),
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
export const fishingHour = (now: number) => new Date(now + KST_OFFSET).getUTCHours();
const dayFish = new Set<Fish>([
  "wrasse", "amberjack", "clownfish", "butterflyfish", "flyingfish", "blueTang",
  "mackerel", "redSnapper", "bluefinTuna", "swordfish", "royalGramma", "mahiMahi",
  "oceanSunfish", "mantaRay", "sailfish", "whaleShark",
]);
const nightFish = new Set<Fish>([
  "wolffish", "dogfish", "monkfish", "lionfish", "needlefish", "crayfish",
  "seaRobin", "oarfish", "coelacanth", "morayEel", "hammerhead",
]);
const coolSeason = new Set<Fish>([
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
  return priceWeight(FISH[fish].price) * (cool === coolSeason.has(fish) ? 1.08 : 1);
}

export function seasonalFishAt(site: FishingSite, roll: number, now: number): Fish {
  const fish = FISH_BY_SITE[site].filter(id => catchWeight(id, now) > 0);
  let ticket = roll * fish.reduce((sum, id) => sum + catchWeight(id, now), 0);
  for (const id of fish) {
    ticket -= catchWeight(id, now);
    if (ticket < 0) return id;
  }
  return fish[fish.length - 1];
}
