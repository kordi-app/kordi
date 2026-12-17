import { touchesFishingRock } from "./engine/fishing-rocks";
import { describe, expect, it } from "vitest";
import { hallFishingTargetAt, isFishingWater } from "./engine/hall-shore";
import { applyFishing, emptyFishingLedger } from "./lib/neon-fishing";
import { seaDepth, seaDistance } from "./engine/water";
import { catchWeight, FISH, FISH_BY_SITE, seasonalFishAt } from "./lib/fishing-catalog";
import { swimRoute } from "./swim-route";
import { planEncounter, SPLASH_MS } from "./lib/fishing-encounter";
import { oceanShadowPose, schoolNear, swimRange, visibleSchool, SHADOW_CACHE_RADIUS, SHADOW_CACHE_UPDATE, SHADOW_COOLDOWN_MS, SHADOW_PROFILES, SWIM_STYLE, shadowAtCell, shadowCooldownOpacity, shadowForCast, shadowOpacity, shadowReleaseOpacity, shadowsNear, shadowSpecies, shadowSwimStyle } from "./fishing-water";

describe("fishing habitats", () => {
  it("finds the fish in front of a selected spot but does not reward an empty splash", () => {
    const creek = isFishingWater.bind(null, true);
    expect(shadowForCast({ x: 51, z: 5 }, creek)?.x).toBeCloseTo(49.814705882);
    expect(creek({ x: 52, z: 3 })).toBe(true);
    expect(shadowForCast({ x: 52, z: 3 }, creek)).toBeUndefined();
    expect(shadowForCast({ x: 50, z: 6 }, () => false)).toBeUndefined();
  });

  it("leaves holes, varies each position and fades instead of switching at the range boundary", () => {
    const cells = Array.from({ length: 30 }, (_, x) => shadowAtCell(x, 18));
    expect(cells.some((cell) => !cell)).toBe(true);
    const offsets = cells.flatMap((cell, x) => cell ? [cell.x - x * 4] : []);
    expect(new Set(offsets).size).toBeGreaterThan(10);
    expect(shadowOpacity(8)).toBe(1);
    expect(shadowOpacity(11)).toBe(.5);
    expect(shadowOpacity(14)).toBe(0);
  });

  it("keeps roaming fish until their opacity is zero, even before the next cache update", () => {
    const furthestRoam = 14;
    expect(shadowOpacity(SHADOW_CACHE_RADIUS - furthestRoam - SHADOW_CACHE_UPDATE)).toBe(0);
    expect(shadowsNear({ x: 0, z: 55 }, SHADOW_CACHE_RADIUS, () => true).length).toBeGreaterThan(0);
  });

  it("keeps the replacement hidden while the old fish escapes and fades it in after the cooldown", () => {
    const now = 30_000;
    const until = now + SHADOW_COOLDOWN_MS;
    expect(shadowCooldownOpacity(undefined, now)).toBe(1);
    expect(shadowCooldownOpacity(until, now)).toBe(0);
    expect(shadowCooldownOpacity(until, now + 240)).toBe(0);
    expect(shadowCooldownOpacity(until, until)).toBe(0);
    expect(shadowCooldownOpacity(until, until + 400)).toBe(.5);
    expect(shadowCooldownOpacity(until, until + 800)).toBe(1);
    expect(shadowReleaseOpacity(true, 0)).toBe(0);
    expect(shadowReleaseOpacity(true, 120)).toBe(0);
    expect(shadowReleaseOpacity(false, 635)).toBe(.5);
    expect(shadowReleaseOpacity(false, 1150)).toBe(0);
  });

  it("only attracts a visible shadow from its face and matches the account school's species", () => {
    const fish = shadowAtCell(-1, 13)!;
    const dx = Math.sin(fish.facing), dz = Math.cos(fish.facing);
    const single = ({ x, z }: { x: number; z: number }) =>
      [[fish.x, fish.z], [fish.x + dx, fish.z + dz], [fish.x - dx, fish.z - dz]].some(([px, pz]) => px === x && pz === z);
    expect(shadowForCast({ x: fish.x + dx, z: fish.z + dz }, single)?.key).toBe(fish.key);
    expect(shadowForCast({ x: fish.x - dx, z: fish.z - dz }, single)).toBeUndefined();
    const at = Date.UTC(2026, 11, 8, 3);
    expect(shadowSpecies("front", fish, at)).toBe("parrotfish");
    expect(SHADOW_PROFILES.seahorse[0]).not.toBe(SHADOW_PROFILES.needlefish[0]);
    expect(shadowSpecies("north", shadowAtCell(3, -21)!, at)).toBe("mackerel");
  });

  it("gives rare giants the same territory as HarborSchools and distinct large silhouettes", () => {
    expect(shadowSpecies("front", { cellX: -1, cellZ: 13 }, 1797847200000)).toBe("mantaRay");
    expect(shadowSpecies("front", { cellX: 2, cellZ: 17 }, 1796781600000)).toBe("whaleShark");
    expect(shadowSpecies("north", { cellX: 7, cellZ: -21 }, 1797292800000)).toBe("coelacanth");
    expect(SHADOW_PROFILES.mantaRay[1]).toBeGreaterThan(SHADOW_PROFILES.stingray[1]);
    expect(SHADOW_PROFILES.mantaRay[0]).not.toBe(SHADOW_PROFILES.flyingfish[0]);
    expect(SHADOW_PROFILES.whaleShark[1]).toBeGreaterThan(SHADOW_PROFILES.mantaRay[1]);
    expect(SHADOW_PROFILES.whaleShark[0]).not.toBe(SHADOW_PROFILES.mantaRay[0]);
    expect(SHADOW_PROFILES.hammerhead[1]).toBeGreaterThan(SHADOW_PROFILES.dogfish[1] * 1.5);
    expect(SHADOW_PROFILES.hammerhead[1]).toBeGreaterThan(SHADOW_PROFILES.mantaRay[1]);
    expect(SHADOW_PROFILES.hammerhead[0]).not.toBe(SHADOW_PROFILES.whaleShark[0]);
    expect(SHADOW_PROFILES.swordfish[0]).not.toBe(SHADOW_PROFILES.oarfish[0]);
  });

  it("has no silhouettes on dry land, on the bridge, or outside the creek", () => {
    const creek = isFishingWater.bind(null, true);
    const schools = shadowsNear({ x: 49, z: 0 }, 12, creek);
    expect(schools.length).toBeGreaterThan(2);
    expect(schools.every(point => creek(point) && Math.abs(point.z) > 2.15)).toBe(true);
    expect(shadowsNear({ x: Infinity, z: 0 }, 12, creek)).toEqual([]);
  });

  it("animates the fish by their swimming style, not just their size", () => {
    expect(shadowSwimStyle(SHADOW_PROFILES.minnow)).toBe(SWIM_STYLE.dart);
    expect(shadowSwimStyle(SHADOW_PROFILES.hammerhead)).toBe(SWIM_STYLE.sweep);
    expect(shadowSwimStyle(SHADOW_PROFILES.whaleShark)).toBe(SWIM_STYLE.sweep);
    expect(shadowSwimStyle(SHADOW_PROFILES.bluefinTuna)).toBe(SWIM_STYLE.surge);
    expect(shadowSwimStyle(SHADOW_PROFILES.morayEel)).toBe(SWIM_STYLE.slither);
    expect(shadowSwimStyle(SHADOW_PROFILES.stingray)).toBe(SWIM_STYLE.ray);
    expect(shadowSwimStyle(SHADOW_PROFILES.mantaRay)).toBe(SWIM_STYLE.ray);
    expect(shadowSwimStyle(SHADOW_PROFILES.seahorse)).toBe(SWIM_STYLE.hover);
  });

  it("follows the same moving saltwater fish as the account server", () => {
    const at = Date.UTC(2026, 11, 8, 3);
    const water = isFishingWater.bind(null, false);
    const home = shadowAtCell(-1, 13)!;
    const pose = { x: 0, z: 0, facing: 0 };
    const first = { ...oceanShadowPose(home, at, water, pose) };
    expect(first.x).toBeCloseTo(-.8057696304118014, 7);
    expect(first.z).toBeCloseTo(53.95102413130194, 7);
    const target = { x: -.838, z: 53.733 };
    expect(shadowForCast(target, water, { now: at, ocean: true })).toMatchObject({ key: home.key, ...first });
    expect(oceanShadowPose(home, at + 5700, water, pose)).not.toEqual(first);
    for (let step = 0; step < 160; step++) expect(water(oceanShadowPose(home, at + step * 700, water, pose))).toBe(true);
  });
});

it("uses the splash for fright and keeps swimming until the feeding turn", () => {
  const at = 1796702400000;
  const water = isFishingWater.bind(null, true);
  const [home] = schoolNear("stream", shadowAtCell(12, 1)!, .01, at, water);
  const pose = oceanShadowPose(home, at + 860, home.water, { x: 0, z: 0, facing: 0 });
  const target = { x: pose.x + .1 * Math.sin(pose.facing), z: pose.z + .1 * Math.cos(pose.facing) };
  const plan = (roll: number) => planEncounter("stream", target, at, "basic", false, {}, 0, false, water, () => roll);
  expect(plan(.01).encounter.frightened).toContain(home.key);
  expect(plan(.6)).toMatchObject({ shadow: home.key, encounter: { notice: 1460, arrival: 1760 }, bite: at + 4270 });
  expect(plan(.3).encounter.notice).toBeLessThan(plan(.6).encounter.notice);
});

it("keeps the surf empty and excludes a manta from a shallow cell even with paid bait", () => {
  const at = 1797847200000;
  const water = isFishingWater.bind(null, false);
  const home = shadowAtCell(-1, 13)!;
  expect(shadowSpecies("front", home, at)).toBe("mantaRay");
  expect(water(home)).toBe(true);
  expect(seaDistance(home.x, home.z)).toBeLessThan(FISH.mantaRay.minShore);
  const school = schoolNear("front", home, 12, at, water);
  expect(school.some(f => f.key === home.key)).toBe(false);
  expect(school.some(f => f.species === "goby")).toBe(true);
  for (const f of school) {
    for (let dt = 0; dt < 192000; dt += 1200) {
      const pose = oceanShadowPose(f, at + dt, f.water, { x: 0, z: 0, facing: 0 });
      expect(seaDistance(pose.x, pose.z)).toBeGreaterThanOrEqual(FISH[f.species].minShore);
    }
  }
  const surf = { x: 30, z: 50 };
  expect(water(surf)).toBe(true);
  expect(planEncounter("front", surf, at, "basic", true, {}, 0, false, water, () => .1).dry).toBe(true);
});

it.each([
  ["front", 3, 14, 1796706000000, "seahorse", 13.3101416571, 56.4376156330],
  ["front", 6, 17, 1796706000000, "goby", 25.0901382656, 67.8946848558],
  ["north", 8, -26, 1796706000000, "smelt", 36.6532591328, -97.0678244405],
  ["stream", 10, -4, 1796799600000, "crayfish", 42.3229386062, -13.7884994116],
] as const)("matches the server's %s school and splash position", (site, cx, cz, at, species, x, z) => {
  const home = shadowAtCell(cx, cz)!;
  const [fish] = schoolNear(site, home, .01, at, isFishingWater.bind(null, site === "stream"));
  expect(fish.species).toBe(species);
  const pose = oceanShadowPose(fish, at + 860, fish.water, { x: 0, z: 0, facing: 0 });
  expect(pose.x).toBeCloseTo(x, 7);
  expect(pose.z).toBeCloseTo(z, 7);
  expect(oceanShadowPose(fish, at + 860 + 192000, fish.water, { ...pose })).not.toEqual(pose);
});

it.each([
  ["front", 26, 63, "7:17", "barracuda", 1796706000000],
  ["north", 36, -93, "8:-25", "dogfish", 1797055200000],
  ["front", 121, 4, "33:0", "barracuda", 1796835600000],
  ["north", -121, -32, "-31:-10", "atlanticSalmon", 1796803200000],
] as const)("catches the visible %s fish from (%s, %s) with starter tackle", (site, x, z, key, fish, at) => {
  const home = visibleSchool(site, { x, z }, at).find(f => f.key === key)!;
  expect(home.species).toBe(fish);
  const pose = oceanShadowPose(home, at + SPLASH_MS, home.water, { x: 0, z: 0, facing: 0 });
  const target = { x: pose.x + .8 * Math.sin(pose.facing), z: pose.z + .8 * Math.cos(pose.facing) };
  expect(hallFishingTargetAt(x, z, target)?.site).toBe(site);
  const line = { id: "deep", site };
  const cast = applyFishing(emptyFishingLedger(), { ...line, type: "cast", at, target, hunt: true,
    live: true, waitRoll: 0, fishRoll: 0 }).ledger;
  const bite = applyFishing(cast, { ...line, type: "search", at: at + SPLASH_MS, habitat: "open",
    localWater: point => isFishingWater(false, point) }, () => .6).ledger;
  expect(bite.cast?.shadow).toBe(key);
  const reeled = applyFishing(bite, { ...line, type: "reel", at: bite.cast!.bite + 300 });
  expect(reeled.receipt).toEqual({ type: "caught", fish });
  expect(reeled.ledger.basket[fish]).toBe(1);
});

it.each(["front", "north"] as const)("preserves every %s open-water draw interval across the shelf", site => {
  for (const month of [5, 11]) for (const hour of [0, 3]) {
    const at = Date.UTC(2026, month, 8, hour);
    const pool = FISH_BY_SITE[site].filter(id => catchWeight(id, at) > 0);
    const total = pool.reduce((sum, id) => sum + catchWeight(id, at), 0);
    let left = 0;
    for (const id of pool) {
      const right = left + catchWeight(id, at) / total;
      for (const shore of [8, 12, 20]) {
        expect(seasonalFishAt(site, left + 1e-10, at, undefined, shore)).toBe(id);
        expect(seasonalFishAt(site, right - 1e-10, at, undefined, shore)).toBe(id);
      }
      left = right;
    }
  }
});

it("steers existing fish along the depth gradient on both axes", () => {
  for (const [x, z] of [[0, 57], [115, 0], [0, -87], [-115, 0]]) {
    const home = { x, z, facing: 0 };
    const { ax, az, mid } = swimRoute(home, "whaleShark", 0, () => true);
    expect(seaDepth(x + ax * mid, z + az * mid)).toBeGreaterThan(seaDepth(x, z));
  }
  const coast = swimRoute({ x: 26, z: 67, facing: 0 }, "goby", 0, () => true);
  expect(seaDepth(26 + coast.ax * coast.mid, 67 + coast.az * coast.mid)).toBeLessThan(seaDepth(26, 67));
  expect(seaDepth(26, 67)).toBeGreaterThan(16);
  expect(seaDepth(36, -97)).toBeGreaterThan(16);
});

it("concentrates fish only in suitable habitat without overriding the day or shore limits", () => {
  const day = Date.UTC(2026, 11, 8, 3), night = day + 3 * 3600000;
  const rolls = Array.from({ length: 500 }, (_, index) => (index + .5) / 500);
  const creek = (at: number, bed?: string) =>
    rolls.filter(roll => seasonalFishAt("stream", roll, at, bed) === "crayfish").length;
  expect(creek(day, "rocks")).toBe(0);
  expect(creek(night, "rocks")).toBeGreaterThan(creek(night) * 2);
  const north = (depth: number) => rolls.map(roll => seasonalFishAt("north", roll, day, "sand", depth));
  const open = rolls.map(roll => seasonalFishAt("north", roll, day));
  expect(north(3)).toEqual(open);
  expect(north(4).filter(id => id === "cod").length).toBeGreaterThan(open.filter(id => id === "cod").length);
  const reef = (bed?: string) => rolls.filter(roll => seasonalFishAt("front", roll, day, bed, 4) === "clownfish").length;
  expect(reef("reef")).toBeGreaterThan(reef());
});

it("excludes the reef cleft and keeps full silhouettes off rocks throughout a swim cycle", () => {
  const at = 1796706000000;
  const rock = shadowAtCell(3, 13)!;
  expect(touchesFishingRock(rock, FISH.blueTang.rockRadius)).toBe(true);
  expect(schoolNear("front", rock, .01, at, isFishingWater.bind(null, false))).toEqual([]);
  expect(touchesFishingRock({ x: -7.3663, z: 55.6941 }, 0)).toBe(true);
  expect(touchesFishingRock({ x: -2.5, z: 55.3 }, .5)).toBe(false);
  for (const species of Object.keys(FISH) as (keyof typeof FISH)[]) {
    expect(FISH[species].rockRadius).toBeGreaterThanOrEqual(.56 * 1.15 * SHADOW_PROFILES[species][1]);
  }
  for (const site of ["front", "north", "stream"] as const) {
    const center = site === "front" ? { x: 0, z: 55 } : site === "north" ? { x: 16, z: -84 } : { x: 49, z: 0 };
    const school = schoolNear(site, center, SHADOW_CACHE_RADIUS, at, isFishingWater.bind(null, site === "stream"));
    expect(school.length).toBeGreaterThan(0);
    for (const home of school) {
      for (let t = 0; t < 192000; t += 800) {
        const pose = oceanShadowPose(home, at + t, home.water, { x: 0, z: 0, facing: 0 });
        expect(touchesFishingRock(pose, FISH[home.species].rockRadius)).toBe(false);
      }
    }
  }
});

it("matches the full terrain checks inside and beyond each cached swimming area", () => {
  const at = Date.UTC(2026, 11, 8, 3);
  const sites = [["front", -2.5, 51.8], ["north", 16, -80], ["front", 14, 48], ["stream", 49, 0]] as const;
  let checked = 0;
  for (const [site, x, z] of sites) {
    const exact = schoolNear(site, { x, z }, SHADOW_CACHE_RADIUS, at, p => isFishingWater(site === "stream", p));
    const visible = visibleSchool(site, { x, z }, at);
    expect(visible.map(f => f.key)).toEqual(exact.map(f => f.key));
    for (const [i, fish] of visible.entries()) {
      const range = swimRange(fish.species, fish.chase);
      for (let j = 0; j < 32; j++) {
        const angle = j * Math.PI / 16;
        for (const distance of [range / 2, range, range + 1.5]) {
          const p = { x: fish.x + Math.sin(angle) * distance, z: fish.z + Math.cos(angle) * distance };
          if (fish.water(p) !== exact[i].water(p)) throw new Error(`Water mismatch at ${site} ${fish.key} ${p.x},${p.z}`);
          checked++;
        }
        const pose = oceanShadowPose(fish, at + j * 6100, fish.water, { x: 0, z: 0, facing: 0 });
        expect(Math.hypot(pose.x - fish.x, pose.z - fish.z)).toBeLessThanOrEqual(range);
      }
    }
  }
  expect(checked).toBeGreaterThan(3000);
});

it("can hook the passing hammerhead beyond the old ten-unit search circle", () => {
  const at = 1796713264600;
  const target = { x: 16.264595796165082, z: 65.81730078807225 };
  const water = isFishingWater.bind(null, false);
  const home = shadowAtCell(1, 15)!;
  expect(Math.hypot(target.x-home.x, target.z-home.z)).toBeGreaterThan(10);
  const line = planEncounter("front", target, at, "basic", false, {}, 0, false, water, () => .6);
  expect(line).toMatchObject({ shadow: home.key, fish: "hammerhead", encounter: { notice: 1580 } });
  const fish = visibleSchool("front", target, at).find(f => f.key === home.key)!;
  const pose = oceanShadowPose(fish, at + line.encounter.notice, fish.water, {x:0,z:0,facing:0});
  expect(line.lure?.x).toBeCloseTo(pose.x, 7);
  expect(line.lure?.z).toBeCloseTo(pose.z, 7);
  expect(pose.x).toBeCloseTo(15.8935132480, 7);
  expect(pose.z).toBeCloseTo(65.7970629539, 7);
});

it.each([
  ["front", 1, 15, 1796713200000, "hammerhead", 10, 14],
  ["north", -2, -25, 1796702400000, "sardine", 6, 11],
  ["north", -4, -24, 1796702400000, "rockfish", .2, 1],
  ["stream", 12, 3, 1796785200000, "trout", 4, 7],
] as const)("scales the %s route of cell %i,%i to its habitat", (site, x,z, at, species, min, max) => {
  const [f] = schoolNear(site, shadowAtCell(x,z)!, .01, at, isFishingWater.bind(null, site === "stream"));
  expect(f.species).toBe(species);
  let furthest = 0;
  for (let i = 0; i <= 120; i++) {
    const p = oceanShadowPose(f, at+i*1000, f.water, {x:0,z:0,facing:0});
    expect(f.water(p)).toBe(true);
    furthest = Math.max(furthest, Math.hypot(p.x-f.x,p.z-f.z));
  }
  expect(furthest).toBeGreaterThan(min);
  expect(furthest).toBeLessThan(max);
});
