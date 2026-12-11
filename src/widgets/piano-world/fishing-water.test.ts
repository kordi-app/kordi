import { describe, expect, it } from "vitest";
import { isFishingWater } from "./engine/hall-shore";
import { oceanShadowPose, SHADOW_CACHE_RADIUS, SHADOW_CACHE_UPDATE, SHADOW_COOLDOWN_MS, SHADOW_PROFILES, SWIM_STYLE, shadowAtCell, shadowCooldownOpacity, shadowForCast, shadowOpacity, shadowReleaseOpacity, shadowsNear, shadowSpecies, shadowSwimStyle } from "./fishing-water";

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
    const furthestRoam = 1.56;
    expect(shadowOpacity(SHADOW_CACHE_RADIUS - furthestRoam - SHADOW_CACHE_UPDATE)).toBe(0);
    expect(shadowsNear({ x: 0, z: 55 }, SHADOW_CACHE_RADIUS, () => true).length).toBeGreaterThan(0);
  });

  it("fades the shadow during the lift or escape and fades it back in after the cooldown", () => {
    const now = 30_000;
    const until = now + SHADOW_COOLDOWN_MS;
    expect(shadowCooldownOpacity(until, now)).toBe(1);
    expect(shadowCooldownOpacity(until, now + 240)).toBe(.5);
    expect(shadowCooldownOpacity(until, now + 480)).toBe(0);
    expect(shadowCooldownOpacity(until, until + 400)).toBe(.5);
    expect(shadowReleaseOpacity(true, 120)).toBe(.5);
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
    expect(shadowSpecies("front", fish, at)).toBe("pufferfish");
    expect(SHADOW_PROFILES.seahorse[0]).not.toBe(SHADOW_PROFILES.needlefish[0]);
    expect(shadowSpecies("north", shadowAtCell(3, -21)!, at)).toBe("rockfish");
  });

  it("gives rare giants the same territory as HarborSchools and distinct large silhouettes", () => {
    expect(shadowSpecies("front", { cellX: -1, cellZ: 13 }, 1796716800000)).toBe("mantaRay");
    expect(shadowSpecies("front", { cellX: 2, cellZ: 17 }, 1796781600000)).toBe("whaleShark");
    expect(shadowSpecies("north", { cellX: 7, cellZ: -21 }, 1796749200000)).toBe("coelacanth");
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
