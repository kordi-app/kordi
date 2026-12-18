import { describe, expect, it } from "vitest";
import { initialGrowth, remaining } from "../character-stats";
import {
  applyStats,
  restorePotion,
  formingTime,
  roamRadius,
  createHunt,
  flight,
  hunter,
  reach,
  stepHunt,
  reviveHere,
  fallTime,
  windup,
  type Hit,
} from "./meadow-hunt";
import { fieldHeight, meadowTerrain } from "./meadow";
import { idleInput } from "./physics";
import { createPlayerSim, walk } from "./player";
import { buildTerrain, terrainBlocked } from "./terrain";

function trial(x = 0, z = 10, random = () => 0.5) {
  const h = createHunt({ damageRandom: random });
  const p = { x, z, y: 0 };
  // Start the combat trials after the field has populated, before moving into range.
  stepHunt(h, formingTime, { x: 0, y: 0, z: 28 }, 0, false);
  h.facing = Math.PI;
  const hits: Hit[] = [];
  let impacts = 0;
  const run = (seconds: number, pet = false, altitude = 0) => {
    for (let i = 0; i < Math.round(seconds * 100); i++) {
      stepHunt(h, 0.01, p, altitude, pet);
      hits.push(...h.hits);
      if (h.impact) impacts++;
    }
  };
  return { h, p, run, hits, impacts: () => impacts, first: h.monsters[0] };
}

describe("Windflower Meadow combat", () => {
  it("rolls power and critical chance at contact for each cut", () => {
    const rolls = [0, 0.5, 0.5, 0.5, 0.999, 0.5];
    const { h, run, first, hits } = trial(0, 10, () => rolls.shift()!);
    h.held = true;
    run(0.1);
    expect(rolls).toHaveLength(6);
    run(1);
    expect(hits.map(hit => hit.damage)).toEqual([8, 10, 12]);
    expect(first.hp).toBe(0);
    expect(rolls).toHaveLength(0);
  });

  it.each([["cut", 9], ["chord", 20]] as const)("shows full %s damage on a target with 1 HP", (action, damage) => {
    const { first, h, run, hits } = trial();
    first.hp = 1;
    h.buffer = action;
    run(0.3);
    expect(hits).toMatchObject([{ damage, fatal: true }]);
    expect(first.hp).toBe(0);
  });

  it("lets the pet finish a 1 HP slime without clipping the number or rolling a critical", () => {
    const rolls = [0.5, 0.5, 0.5];
    const { h, run, hits, first } = trial(0, 10, () => rolls.shift()!);
    first.hp = 10;
    h.buffer = "cut";
    run(0.5, true);
    expect(hits).toMatchObject([
      { source: "player", damage: 9, fatal: false },
      { source: "pet", damage: 3, fatal: true, critical: false },
    ]);
    expect(first.hp).toBe(0);
  });

  it("allows a fourth hit when three low rolls leave the slime alive", () => {
    const { h, run, first, hits } = trial(0, 10, () => 0.1);
    h.held = true;
    run(1.06);
    expect(first.hp).toBe(3);
    run(0.6);
    expect(hits.filter(hit => hit.source === "player").map(hit => hit.damage)).toEqual([8, 9, 10, 8]);
    expect(first.hp).toBe(0);
  });

  it("rolls independently for each slash target and again for the pet", () => {
    const rolls = [0, 0.5, 0.999, 0.5, 0];
    const { h, run, hits } = trial(3, -13, () => rolls.shift()!);
    h.buffer = "chord";
    run(0.5, true);
    expect(hits.map(hit => [hit.source, hit.damage])).toEqual([
      ["player", 18], ["player", 22], ["pet", 2],
    ]);
    expect(h.monsters[3].hp + h.monsters[4].hp).toBe(18);
    expect(h.fp).toBe(hunter.fp - h.costs.chord);
    expect(rolls).toHaveLength(0);
  });

  it.each([3, 4])("sends the pet to a surviving slash target when the closest slime (%i) dies", (id) => {
    const { h, run, hits } = trial(3, -13);
    h.monsters[id].hp = 1;
    h.monsters[id].z = -16;
    h.buffer = "chord";
    run(.5, true);
    expect(hits.map(hit => [hit.source, hit.target])).toEqual([
      ["player", 3], ["player", 4], ["pet", id === 3 ? 4 : 3],
    ]);
  });

  it("keeps hit feedback without spending the pet's attack if the whole group dies", () => {
    const { h, run, hits, impacts } = trial(3, -13);
    h.monsters[3].hp = h.monsters[4].hp = 1;
    h.buffer = "chord";
    run(.5, true);
    expect(impacts()).toBe(1);
    expect(hits.map(hit => hit.fatal)).toEqual([true, true]);
    expect(h.petReady).toBe(0);
  });

  it("spawns on walkable ground and never attacks a passerby", () => {
    const { h, run, hits } = trial();
    for (const s of h.monsters)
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
      for (const s of h.monsters) {
        const d = Math.hypot(s.x - s.home.x, s.z - s.home.z);
        if (d > 0.7 && s.height > 0) moved.add(s.id);
        farthest = Math.max(farthest, d);
        for (const b of h.monsters)
          if (b !== s) minGap = Math.min(minGap, Math.hypot(s.x - b.x, s.z - b.z));
      }
      expect(h.monsters.some(s => s.jump || s.aggro)).toBe(false);
    }
    expect(farthest).toBeLessThanOrEqual(roamRadius);
    expect(minGap).toBeGreaterThan(1.6);
    expect(moved.size).toBe(h.monsters.length);
    expect(hits).toEqual([]);
  });

  it("can hop clear of the player even if their centres coincide", () => {
    const { first, p, run, hits } = trial(0, 7.75);
    run(3);
    expect(Math.hypot(first.x - p.x, first.z - p.z)).toBeGreaterThan(1.5);
    expect(first.aggro).toBe(false);
    expect(hits[0]).toMatchObject({ source: "slime", damage: 5 });
  });

  it("shares a recovery window across touching slimes without starting pursuit", () => {
    const { h, first, hits, run } = trial(0, 9);
    first.rest = 3;
    Object.assign(h.monsters[1], { x: 0, z: 10.25, home: { x: 0, z: 10.25 }, rest: 3 });
    run(1);
    expect(h.hp).toBe(95);
    expect(hits).toHaveLength(1);
    expect(h.knockback.z).toBeGreaterThan(0);
    expect(h.monsters.some(s => s.aggro || s.jump)).toBe(false);
    run(0.2);
    expect(h.hp).toBe(90);
  });

  it("clears a slime with a jump and can cross a defeated one", () => {
    const { first, h, run } = trial(0, 9);
    run(0.2, false, 1);
    first.hp = 0;
    first.dead = 2;
    run(1.5);
    expect(h.hp).toBe(100);
    expect(h.knockback.remaining).toBe(0);
  });

  it("does not carry a lethal shove through revival", () => {
    const { h, run, hits } = trial(0, 9);
    h.hp = 3;
    run(0.01);
    expect(h.hp).toBe(0);
    expect(hits).toMatchObject([{ source: "slime", fatal: true, damage: 3 }]);
    run(1.25);
    expect(h.hp).toBe(0);
    reviveHere(h);
    expect(h.hp).toBe(100);
    expect(h.knockback.remaining).toBe(0);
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
    expect(first.hp).toBe(21);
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
    expect(first.hp).toBe(21);
    run(0.4);
    expect(first.hp).toBe(11);
    run(0.5);
    h.held = false;
    expect(first.hp).toBe(0);
    expect(hits.map((e) => e.damage)).toEqual([9, 10, 11]);
    expect(hits[2].fatal).toBe(true);
    run(6.1);
    expect(first.hp).toBe(30);
    expect(first.aggro).toBe(false);
    expect(h.hp).toBe(100);
  });
  it.each([["fast", 1.35], ["normal", 1], ["slow", .7]] as const)(
    "scales basic attacks at %s speed while keeping hit stop and chord timing fixed", (speed, rate) => {
      for (const action of ["cut", "chord"] as const) {
        const { h, p } = trial();
        h.attackSpeed = speed;
        h.buffer = action;
        const contact = action === "cut" ? .12 / rate : .22;
        const duration = action === "cut" ? .36 / rate : .56;
        const stop = action === "cut" ? .032 : .065;
        const advance = (dt: number) => stepHunt(h, dt, p, 0, false);
        advance(contact - .01);
        expect(h.impact).toBeNull();
        advance(.025);
        expect(h.impact).toBe(h.swing);
        expect(h.swing!.freeze).toBeCloseTo(stop - .015, 6);
        expect(h.swing!.age).toBeCloseTo(h.swing!.contact, 6);
        advance(duration - contact + stop - .016);
        expect(h.swing).not.toBeNull();
        advance(.002);
        expect(h.swing).toBeNull();
      }
    },
  );

  it.each([30, 60, 120])("hits a slime touching the visible tip of each cut at %i fps", fps => {
    // Front tip distances measured on the 1.6 scale avatar at the contact poses.
    for (const [stage, tip] of [3.74, 3.57, 3.95].entries()) {
      for (const gap of [0.6, 1.15]) {
        const { h, first, p } = trial();
        first.z = first.home.z = p.z - (tip + gap);
        first.rest = 3;
        h.combo = stage;
        h.comboUntil = h.time + 1;
        h.buffer = "cut";
        const hits: Hit[] = [];
        for (let i = 0; i < Math.ceil(.4 * fps); i++) {
          stepHunt(h, 1 / fps, p, 0, false);
          hits.push(...h.hits);
        }
        expect(hits.map(hit => hit.damage)).toEqual(gap < 1 ? [9 + stage] : []);
      }
    }
  });

  it("catches a moving slime on the outgoing blade without extra hits, stops or pet assists", () => {
    const { h, first, run, hits, impacts } = trial();
    first.z = first.home.z = 5.3;
    first.rest = 3;
    h.buffer = "cut";
    run(.14, true);
    expect(hits).toEqual([]);
    first.z += .24;
    run(.45, true);
    expect(hits.map(hit => hit.source)).toEqual(["player", "pet"]);
    expect(impacts()).toBe(1);
  });

  it("remembers a graze as the player runs past, but never swings through the recovery", () => {
    const { h, p, first, hits, run } = trial();
    first.rest = 3;
    p.z = first.z + .35;
    h.buffer = "cut";
    run(.1, false, 1);
    expect(hits).toEqual([]);
    p.z = first.z - .04;
    run(.1, false, 1);
    expect(hits.map(hit => hit.damage)).toEqual([9]);

    const miss = trial();
    miss.h.buffer = "cut";
    miss.h.facing = 0;
    miss.run(.23);
    miss.first.z = miss.p.z + 2;
    miss.run(.2);
    expect(miss.hits).toEqual([]);
  });

  it("counts the edge of the slime, favours the aimed cut and never hits a second body", () => {
    const { h, first, hits, run } = trial();
    h.intent = Math.PI;
    Object.assign(first, { x: 2.9, z: 9.6, rest: 3 });
    h.buffer = "cut";
    run(.25);
    expect(hits.map(hit => hit.target)).toEqual([0]);

    const cluster = trial();
    Object.assign(cluster.h.monsters[1], { x: 1.7, z: 9.4, rest: 3 });
    cluster.h.buffer = "cut";
    cluster.run(.35);
    expect(cluster.hits.map(hit => hit.target)).toEqual([0]);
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
    expect(h.fp).toBe(hunter.fp - h.costs.chord);
    h.buffer = "chord";
    run(0.35);
    expect(impacts()).toBe(2);
    expect(h.fp).toBe(hunter.fp - 2 * h.costs.chord);
    expect(hits.map(e => e.damage)).toEqual([20, 20, 20, 20]);
    expect(h.monsters[5].jump).toBeNull();
  });
  it("leaves room between nearby slimes after landing a simultaneous attack", () => {
    const { h, run } = trial(3, -13);
    h.buffer = "chord";
    run(2.2);
    const [a, b] = h.monsters.slice(3);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.8);
    expect(h.hp).toBe(95);
  });
  it("rejects targets behind or just outside either edge", () => {
    const { h, run, hits } = trial();
    const outside = reach.sector + 0.01;
    Object.assign(h.monsters[0], { z: 12 });
    for (const side of [-1, 1])
      Object.assign(h.monsters[side + 2], { x: side * 3 * Math.sin(outside), z: 10 - 3 * Math.cos(outside) });
    for (const s of h.monsters) s.home = { x: s.x, z: s.z };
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
      [0, "player", 9],
      [0, "pet", 3],
    ]);
    const other = trial();
    other.h.buffer = "cut";
    other.run(0.2, true);
    other.run(0.3);
    expect(other.hits).toHaveLength(1);
  });
  it("chains buffered slashes immediately after each swing until FP runs out", () => {
    const { h, run } = trial(0, 28);
    h.buffer = "chord";
    run(0.01);
    for (const fp of [28, 16, 4]) {
      expect(h.swing?.stage).toBe(3);
      expect(h.fp).toBe(fp);
      h.buffer = "chord";
      run(0.56);
    }
    expect(h.swing).toBeNull();
    expect(h.fp).toBe(4);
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
  it("waits for a choice indefinitely and revives without resuming held attacks", () => {
    const { h, run } = trial();
    h.hp = 5;
    h.buffer = "cut";
    run(1.2);
    expect(h.hp).toBe(0);
    run(1.4);
    run(6);
    expect(h.hp).toBe(0);
    expect(h.down).toBe(fallTime);
    reviveHere(h);
    expect(h.hp).toBe(hunter.hp);
    expect(h.swing).toBeNull();
  });

  it("keeps a simultaneous chord hit but leaves its hit stop behind on revival", () => {
    const { h, p, first, run } = trial();
    h.hp = 5;
    h.buffer = "chord";
    run(.21);
    first.z = p.z - 1;
    stepHunt(h, .02, p, 0, false);
    expect(h.hits.map(hit => hit.source)).toEqual(["player", "slime"]);
    expect(h.impact?.stage).toBe(3);
    expect(h.swing).toBeNull();
    expect(h.down).toBeGreaterThan(0);
    p.z = 28;
    run(1.3);
    reviveHere(h);
    h.buffer = "cut";
    run(.01);
    expect(h.swing?.age).toBeCloseTo(.01);
  });
});

describe("slime knockback", () => {
  function shove(z: number) {
    const { h, p, run } = trial(0, z);
    const player = createPlayerSim({ ...p, y: fieldHeight(p.x, p.z), set() {} });
    const env = { bounds: { x: 40, zMin: -40, zMax: 40 }, course: null, island: meadowTerrain, props: [], players: [] };
    const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
    const keys = idleInput();
    const tick = (dt: number, viewYaw = 0) => walk(player, keys, dt, env, motion, viewYaw, h.knockback);
    run(0.01);
    return { h, tick, keys, player, env };
  }

  it.each([20, 60, 144])("pushes away at %i fps without turning to face the shove", fps => {
    const { tick, keys, player, h } = shove(9);
    keys.up = true;
    player.vz = -5;
    for (let i = 0; i < Math.ceil(0.18 * fps); i++) {
      const step = tick(1 / fps);
      expect(step.speed).toBe(0);
      expect(step.inputHeading).toBeCloseTo(Math.PI);
    }
    expect(player.pos.z).toBeCloseTo(9.95);
    expect(h.knockback.remaining).toBe(0);
    expect(tick(1 / fps).speed).toBeGreaterThan(0);
  });

  it("resolves a coincident hit against terrain and preserves camera-relative controls", () => {
    const { tick, keys, player, env, h } = shove(7.75);
    expect(h.knockback.z).toBeGreaterThan(1.5);
    env.island = buildTerrain([{ foot: { shape: "box", x: 0, z: 9, w: 5, d: 0.2 }, top: 4, bottom: -1 }]);
    keys.stickX = 1;
    expect(tick(0.02, Math.PI / 4).inputHeading).toBeCloseTo(3 * Math.PI / 4);
    keys.stickX = 0;
    keys.left = true;
    expect(tick(0.02, Math.PI / 4).inputHeading).toBeCloseTo(-Math.PI / 4);
    keys.left = false;
    for (let i = 0; i < 9; i++) expect(tick(0.02).inputHeading).toBeNull();
    expect(player.pos.z).toBeGreaterThan(7.75);
    expect(player.pos.z).toBeLessThan(8.5);
  });
});

describe("character attributes", () => {
  it("earns only one point per level after level one", () => {
    expect(remaining(1, initialGrowth.attributes)).toBe(0);
    expect(remaining(4, { ...initialGrowth.attributes, vigor: 1, mind: 1 })).toBe(1);
  });

  it("changes attack and slash damage without buffing pets", () => {
    const { h, run, hits } = trial();
    applyStats(h, { ...initialGrowth.attributes, strength: 2 });
    h.buffer = "cut";
    run(0.55, true);
    expect(hits.map((hit) => hit.damage)).toEqual([11, 3]);

    const sweep = trial(3, -13);
    applyStats(sweep.h, { ...initialGrowth.attributes, dexterity: 10, intelligence: 2 });
    sweep.h.buffer = "chord";
    sweep.run(0.5);
    expect(sweep.hits.map((hit) => hit.damage)).toEqual([24, 24]);
    expect(sweep.h.fp).toBe(hunter.fp - sweep.h.costs.chord);
  });

  it("rolls criticals per player target, including the dexterity bonus", () => {
    const rolls = [0.5, 0.049, 0.5, 0.05];
    const { h, run, hits } = trial(3, -13, () => rolls.shift()!);
    h.buffer = "chord";
    run(0.3);
    expect(hits).toMatchObject([{ damage: 30, critical: true }, { damage: 20, critical: false }]);

    const cut = trial(0, 10, () => 0.1);
    applyStats(cut.h, { ...initialGrowth.attributes, dexterity: 10 });
    cut.h.buffer = "cut";
    cut.run(0.5, true);
    expect(cut.hits).toMatchObject([{ damage: 12, critical: true }, { damage: 2, critical: false }]);
  });

  it("keeps the same encounter, potion counts and depleted bars on account updates", () => {
    const { h, run, first } = trial();
    const points = { ...initialGrowth.attributes, vigor: 2, mind: 2 };
    h.hp = 75;
    h.fp = 30;
    h.health = 2;
    h.recover = 1.2;
    first.hp = 20;
    applyStats(h, points);
    applyStats(h, points);
    expect([h.hp, h.fp, h.health, h.recover, h.monsters[0].hp]).toEqual([90, 37.5, 2, 1.2, 20]);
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
    expect(h.hp).toBe(0);
    reviveHere(h);
    expect([h.hp, h.fp]).toEqual([130, 50]);
  });
});

it("charges the equipped weapon's independent light and heavy costs only on a successful start", () => {
  for (const [action, cost] of [["cut", 5], ["chord", 7]] as const) {
    const h = createHunt({ attackSpeed: "normal", costs: { cut: 5, chord: 7 } });
    const p = { x: 0, y: 0, z: 28 };
    h.recover = 1;
    h.fp = cost - 1;
    h.buffer = action;
    stepHunt(h, .01, p, 0, false);
    expect(h.swing).toBeNull();
    expect(h.fp).toBe(cost - 1);
    h.fp = cost;
    h.buffer = action;
    stepHunt(h, .01, p, 0, false);
    expect(h.swing?.stage).toBe(action === "cut" ? 0 : 3);
    expect(h.fp).toBe(0);
  }
});

describe("Bell lamb", () => {
  function encounter() {
    const h = createHunt({ field: "pasture", damageRandom: () => .5 });
    const lamb = h.monsters.find(s => s.species === "bell-lamb")!;
    const p = { x: lamb.x, z: lamb.z + 3.5, y: 0 };
    const hits: Hit[] = [];
    const bells: number[] = [];
    const tick = (seconds: number, height = 0, pet = false) => {
      for (let i = 0; i < Math.round(seconds * 100); i++) {
        stepHunt(h, .01, p, height, pet);
        hits.push(...h.hits);
        if (h.bell) bells.push(h.bell);
      }
    };
    stepHunt(h, formingTime, p, 0, false);
    h.facing = Math.PI;
    return { h, p, lamb, hits, bells, tick };
  }

  it("waits for a hit, telegraphs without moving, then deals one impact", () => {
    const { h, lamb, hits, bells, tick } = encounter();
    tick(.5);
    expect(lamb.rush).toBeNull();
    h.buffer = "cut";
    tick(.16);
    expect(bells).toHaveLength(1);
    expect(lamb.rush).not.toBeNull();
    tick(.65);
    expect(lamb.z).toBe(lamb.home.z);
    expect(h.hp).toBe(hunter.hp);
    tick(.6);
    expect(lamb.rush).toBeNull();
    expect(hits.filter(hit => hit.source === "bell-lamb")).toMatchObject([{ damage: 7 }]);
    expect(h.hp).toBe(hunter.hp - 7);
  });

  it.each(["step", "jump"])("respects a %s out of the locked line", dodge => {
    const { h, p, lamb, tick } = encounter();
    h.buffer = "cut";
    tick(.45);
    expect(lamb.rush).not.toBeNull();
    if (dodge === "step") p.x += 2;
    tick(1.2, dodge === "jump" ? 1.2 : 0);
    expect(lamb.x).toBeCloseTo(lamb.home.x);
    expect(lamb.z).toBeGreaterThan(p.z);
    expect(h.hp).toBe(hunter.hp);
    expect(lamb.rush).toBeNull();
  });

  it("allows a pet to finish the lamb before impact and respawns the same species", () => {
    const { h, p, lamb, hits, tick } = encounter();
    lamb.hp = 10;
    h.buffer = "cut";
    tick(.5, 0, true);
    expect(hits).toMatchObject([{ source: "player" }, { source: "pet", target: lamb.id, fatal: true }]);
    expect(lamb.rush).toBeNull();
    expect(lamb.hp).toBe(0);
    p.z += 10;
    tick(6);
    expect(lamb).toMatchObject({ species: "bell-lamb", hp: 42, aggro: false, travel: 0 });
    expect(h.hp).toBe(hunter.hp);
  });
});
