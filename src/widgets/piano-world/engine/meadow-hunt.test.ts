import { describe, expect, it } from "vitest";
import { initialGrowth, remaining } from "../character-stats";
import {
  applyStats,
  restorePotion,
  roamRadius,
  createHunt,
  flight,
  hunter,
  reach,
  stepHunt,
  windup,
  type Hit,
} from "./meadow-hunt";
import { fieldHeight, meadowTerrain } from "./meadow";
import { terrainBlocked } from "./terrain";

function trial(x = 0, z = 10) {
  const h = createHunt();
  const p = { x, z, y: 0 };
  h.facing = Math.PI;
  const hits: Hit[] = [];
  let impacts = 0;
  const run = (seconds: number, pet = false, altitude = 0) => {
    for (let i = 0; i < Math.round(seconds * 100); i++) {
      stepHunt(h, 0.01, p, altitude, pet);
      hits.push(...h.hits);
      if (h.connected) impacts++;
    }
  };
  return { h, p, run, hits, impacts: () => impacts, first: h.slimes[0] };
}

describe("Windflower Meadow combat", () => {
  it("spawns on walkable ground and never attacks a passerby", () => {
    const { h, run, hits } = trial();
    for (const s of h.slimes)
      expect(terrainBlocked(meadowTerrain, s.x, s.z, fieldHeight(s.x, s.z))).toBe(false);
    run(10);
    expect(hits).toHaveLength(0);
    expect(h.hp).toBe(100);
  });
  it("roams independently around each clearing without telegraphing or hurting a passerby", () => {
    const { h, hits, run } = trial(0, 28);
    const moved = new Set<number>();
    let minGap = Infinity;
    let farthest = 0;
    for (let i = 0; i < 450; i++) {
      run(0.1);
      for (const s of h.slimes) {
        const d = Math.hypot(s.x - s.home.x, s.z - s.home.z);
        if (d > 0.7 && s.height > 0) moved.add(s.id);
        farthest = Math.max(farthest, d);
        for (const b of h.slimes)
          if (b !== s) minGap = Math.min(minGap, Math.hypot(s.x - b.x, s.z - b.z));
      }
      expect(h.slimes.some(s => s.jump || s.aggro)).toBe(false);
    }
    expect(farthest).toBeLessThanOrEqual(roamRadius);
    expect(minGap).toBeGreaterThan(1.6);
    expect(moved.size).toBe(h.slimes.length);
    expect(hits).toEqual([]);
  });

  it("can hop clear even when the player stands exactly on its home", () => {
    const { first, p, run, hits } = trial(0, 7.75);
    run(3);
    expect(Math.hypot(first.x - p.x, first.z - p.z)).toBeGreaterThan(1.5);
    expect(hits).toEqual([]);
  });

  it("keeps the splash on the mark but lands outside the player at point blank range", () => {
    for (const z of [7.75, 8.08]) {
      const { first, h, p, run } = trial(0, z);
      h.buffer = "cut";
      run(1.2);
      expect(Math.hypot(first.x - p.x, first.z - p.z)).toBeGreaterThan(1.5);
      expect(h.hp).toBe(95);
    }
  });

  it("interrupts an idle hop on hit and locks the retaliation to the player", () => {
    const { h, p, run, first } = trial(0, 28);
    run(0.56);
    expect(first.height).toBeGreaterThan(0);
    p.x = first.x;
    p.z = first.z + 2;
    h.buffer = "cut";
    run(0.16);
    expect(first.hop).toBeNull();
    expect(first.jump).toMatchObject({ x: p.x, z: p.z });
    expect(first.hp).toBe(20);
    p.z = 28;
    run(8);
    expect(first.aggro).toBe(false);
    expect(Math.hypot(first.x - first.home.x, first.z - first.home.z)).toBeLessThanOrEqual(roamRadius);
  });

  it("waits until contact, chains three separate cuts and resets a defeated slime", () => {
    const { h, run, first, hits } = trial();
    h.held = true;
    run(0.1);
    expect(first.hp).toBe(30);
    run(0.05);
    expect(first.hp).toBe(20);
    run(0.4);
    expect(first.hp).toBe(10);
    run(0.5);
    h.held = false;
    expect(first.hp).toBe(0);
    expect(hits.map((e) => e.damage)).toEqual([10, 10, 10]);
    expect(hits[2].fatal).toBe(true);
    run(6.1);
    expect(first.hp).toBe(30);
    expect(first.aggro).toBe(false);
    expect(h.hp).toBe(100);
  });
  it("does not apply a hit, stop or pet attack on a miss", () => {
    const { h, run, hits, impacts } = trial(0, 28);
    h.buffer = "cut";
    run(1, true);
    expect(hits).toHaveLength(0);
    expect(impacts()).toBe(0);
    expect(h.pet).toBeNull();
  });
  it("telegraphs a fixed landing and damages only once per 2.5 second attack", () => {
    const { h, run, first, hits } = trial();
    h.buffer = "cut";
    run(0.16);
    expect(first.jump).toMatchObject({ x: 0, z: 10 });
    run(windup + flight);
    expect(h.hp).toBe(95);
    run(2.4);
    expect(h.hp).toBe(95);
    run(0.15);
    expect(h.hp).toBe(90);
    expect(hits.filter((e) => e.source === "slime")).toHaveLength(2);
  });
  it("lets the player leave the landing zone or jump over the attack", () => {
    for (const dodge of ["move", "jump"]) {
      const { h, p, run } = trial();
      h.buffer = "cut";
      run(0.5);
      if (dodge === "move") p.x += reach.landing + 0.2;
      run(1, false, dodge === "jump" ? 1 : 0);
      expect(h.hp).toBe(100);
    }
  });
  it("hits only targets inside the fan, with one impact and one FP charge", () => {
    const { h, run, hits, impacts } = trial(3, -13);
    h.buffer = "chord";
    run(0.6);
    expect(hits.map((e) => e.target)).toEqual([3, 4]);
    expect(impacts()).toBe(1);
    expect(h.fp).toBe(hunter.fp - hunter.skillCost);
    h.buffer = "chord";
    run(0.35);
    expect(impacts()).toBe(1);
    expect(h.slimes[5].jump).toBeNull();
  });
  it("leaves room between nearby slimes after landing a simultaneous attack", () => {
    const { h, run } = trial(3, -13);
    h.buffer = "chord";
    run(2.2);
    const [a, b] = h.slimes.slice(3);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.8);
    expect(h.hp).toBe(90);
  });
  it("rejects targets behind or just outside either edge", () => {
    const { h, run, hits } = trial();
    const outside = reach.sector + 0.01;
    Object.assign(h.slimes[0], { z: 11 });
    for (const side of [-1, 1])
      Object.assign(h.slimes[side + 2], { x: side * 3 * Math.sin(outside), z: 10 - 3 * Math.cos(outside) });
    for (const s of h.slimes) s.home = { x: s.x, z: s.z };
    h.buffer = "chord";
    run(0.25);
    expect(hits).toEqual([]);
  });
  it("samples the sector at contact if a slime runs into range", () => {
    const { h, run, hits, first } = trial();
    first.z = 10 - reach.chord - 0.15;
    h.buffer = "chord";
    run(0.25);
    expect(hits.map((e) => e.target)).toEqual([0]);
  });
  it("uses a smaller, delayed hit for the equipped pet and cancels if unequipped", () => {
    const { h, run, hits } = trial();
    h.buffer = "cut";
    run(0.5, true);
    expect(hits.map((e) => [e.target, e.source, e.damage])).toEqual([
      [0, "player", 10],
      [0, "pet", 3],
    ]);
    const other = trial();
    other.h.buffer = "cut";
    other.run(0.2, true);
    other.run(0.3);
    expect(other.hits).toHaveLength(1);
  });
  it("caps potion recovery and enforces the FP cost", () => {
    const { h, run } = trial();
    expect([h.health, h.focus]).toEqual([0, 0]);
    h.hp = 65;
    restorePotion(h, "health");
    run(0.1);
    expect(h.hp).toBe(100);
    h.fp = 0;
    h.buffer = "chord";
    run(0.1);
    expect(h.swing).toBeNull();
    restorePotion(h, "focus");
    run(0.1);
    expect(h.fp).toBeGreaterThanOrEqual(24);
  });
  it("recovers at the entry after defeat without resuming held attacks", () => {
    const { h, run } = trial();
    h.hp = 5;
    h.buffer = "cut";
    run(1.2);
    expect(h.hp).toBe(0);
    run(1.4);
    expect(h.revive).toBe(true);
    expect(h.hp).toBe(hunter.hp);
    expect(h.swing).toBeNull();
  });
});

describe("character attributes", () => {
  it("earns only one point per level after level one", () => {
    expect(remaining(1, initialGrowth.attributes)).toBe(0);
    expect(remaining(4, { ...initialGrowth.attributes, vigor: 1, mind: 1 })).toBe(1);
  });

  it("changes attack damage, slash damage and its interval without buffing pets", () => {
    const { h, run, hits } = trial();
    applyStats(h, { ...initialGrowth.attributes, strength: 2 });
    h.buffer = "cut";
    run(0.55, true);
    expect(hits.map((hit) => hit.damage)).toEqual([12, 3]);

    const sweep = trial(3, -13);
    applyStats(sweep.h, { ...initialGrowth.attributes, dexterity: 10, intelligence: 2 });
    sweep.h.buffer = "chord";
    sweep.run(0.01);
    expect(sweep.h.cooldown).toBe(2);
    sweep.run(0.5);
    expect(sweep.hits.map((hit) => hit.damage)).toEqual([24, 24]);
    expect(sweep.h.fp).toBe(hunter.fp - hunter.skillCost);
  });

  it("keeps the same encounter, potion counts and depleted bars on account updates", () => {
    const { h, run, first } = trial();
    const points = { ...initialGrowth.attributes, vigor: 2, mind: 2 };
    h.hp = 75;
    h.fp = 30;
    h.health = 2;
    h.cooldown = 1.2;
    first.hp = 20;
    applyStats(h, points);
    applyStats(h, points);
    expect([h.hp, h.fp, h.health, h.cooldown, h.slimes[0].hp]).toEqual([90, 37.5, 2, 1.2, 20]);
    restorePotion(h, "health");
    run(0.01);
    restorePotion(h, "focus");
    run(0.01);
    expect([h.hp, h.fp, h.health, h.focus]).toEqual([120, 50, 2, 0]);
    h.hp = 0;
    h.down = 0.1;
    applyStats(h, { ...points, vigor: 3 });
    expect(h.hp).toBe(0);
    run(0.2);
    expect([h.hp, h.fp]).toEqual([130, 50]);
  });
});
