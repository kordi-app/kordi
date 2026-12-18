import { lerpAngle, wrapAngle } from "./physics";
import type { HuntingField } from "./hunting-field";
import { lambHomes, pastureHeight, pastureTerrain } from "./pasture";
import { terrainBlocked } from "./terrain";
import { fieldHeight, randomStream } from "./meadow";
import { attackRates, starterSword, weaponCosts, type AttackSpeed } from "@/entities/character/catalog";
import economy from "@/shared/config/world-economy.json";
import { calculateStats, cutPower, initialGrowth, rollDamage, type Allocation } from "../character-stats";

// Transient, per-player playtest. Nothing here grants inventory, currency or XP.
export const slimeStats = { level: 1, hp: 30, radius: 0.82, attack: 5, defense: 0, speed: 1.5, interval: 2.5 };
export const lambStats = { level: 2, hp: 42, radius: .9, attack: 7, defense: 0, speed: 1.8, interval: 3.1 };
export const charge = { windup: .78, speed: 8.5, range: 4.6, recovery: .54 };
type Species = "slime" | "bell-lamb";
export const hunter = { ...calculateStats(initialGrowth.attributes), petDamage: 3 };
// The simulation and blade trail share the active part of each attack.
export const swingTiming = [
  { contact: .12, duration: .36, lead: .068, follow: .078 },
  { contact: .11, duration: .34, lead: .081, follow: .086 },
  { contact: .19, duration: .50, lead: .101, follow: .065 },
  { contact: .22, duration: .56, lead: .126, follow: .11 },
] as const;
// Front tip distances from the 1.6-scale avatar's contact poses. The arm
// extends less to the sides, where the shorter base cut reach still applies.
const cutTips = [3.75, 3.58, 3.98];
export const reach = { cut: 3.15, chord: 5.2, sector: Math.PI / 3, landing: 1.52, touch: 1.4 };
export const windup = 0.54,
  flight = 0.42;
export type Action = "cut" | "chord" | "health" | "focus";
type Point = { x: number; z: number };
type Body = Point & { y: number };
export type Swing = {
  stage: number;
  rate: number;
  fromYaw: number;
  yaw: number;
  age: number;
  freeze: number;
  contact: number;
  duration: number;
  landed: boolean;
  graze?: Monster;
};
export type Hit = Point & {
  damage: number;
  critical?: boolean;
  source: "pet" | "player" | Species;
  target: number;
  fatal: boolean;
};
export type Monster = ReturnType<typeof spawn>;

// The last part of the existing six-second wait is visible but non-interactive.
export const petDelay = .22;
export const fallTime = .85;
export const formingTime = 0.72;
function spawn(x: number, z: number, id: number, species: Species = "slime") {
  return {
    id,
    species,
    stats: species === "bell-lamb" ? lambStats : slimeStats,
    rush: null as { age: number; remaining: number } | null,
    travel: 0,
    x,
    z,
    home: { x, z },
    hp: 0,
    yaw: 0,
    aggro: false,
    random: randomStream(7187 + id * 7919),
    rest: species === "bell-lamb" ? 2.35 : 0.32 + (id * 0.43) % 1.1,
    hop: null as (Point & { fromX: number; fromZ: number; age: number; duration: number }) | null,
    next: 0,
    hurt: 0,
    impact: 0,
    bounce: 0,
    height: 0,
    dead: formingTime,
    jump: null as (Point & { fromX: number; fromZ: number; age: number }) | null,
  };
}
export function createHunt({
  field = "meadow",
  damageRandom = Math.random,
  attackSpeed = starterSword.speed,
  costs = weaponCosts(starterSword),
}: {
  field?: HuntingField;
  damageRandom?: () => number;
  attackSpeed?: AttackSpeed;
  costs?: { cut: number; chord: number };
} = {}) {
  return {
    damageRandom,
    attackSpeed,
    costs,
    // One isolated target on arrival, then a cluster along the north fork.
    field,
    heightAt: field === "pasture" ? pastureHeight : fieldHeight,
    monsters: field === "pasture" ? lambHomes.map(({ x, z }, id) => spawn(x, z, id, "bell-lamb")) : [
      spawn(0, 7.75, 0),
      spawn(-2.9, 1.6, 1),
      spawn(2.9, 1, 2),
      spawn(1.65, -16.5, 3),
      spawn(4.35, -16.5, 4),
      spawn(6.9, -20.3, 5),
    ],
    limits: calculateStats(initialGrowth.attributes),
    hp: hunter.hp,
    fp: hunter.fp,
    health: 0,
    focus: 0,
    recover: 0,
    time: 0,
    facing: 0,
    intent: null as number | null,
    combo: 0,
    comboUntil: 0,
    down: 0,
    invulnerable: 0,
    knockback: { x: 0, z: 0, remaining: 0, duration: 0.18 },
    revival: 0,
    swing: null as Swing | null,
    buffer: null as "cut" | "chord" | null,
    held: false,
    pet: null as { id: number; due: number } | null,
    petReady: 0,
    hits: [] as Hit[],
    started: false,
    bell: 0,
    // Keep the contact frame even if a simultaneous counterattack cancels the swing.
    impact: null as Swing | null,
  };
}
export type Hunt = ReturnType<typeof createHunt>;

// Changing the build preserves health and focus ratios, including zero while down.
// Leave the current attack, monsters and potion counts untouched.
export function applyStats(h: Hunt, points: Allocation) {
  const next = calculateStats(points);
  if (next.hp !== h.limits.hp && h.hp > 0) h.hp = Math.max(1, Math.floor((h.hp * next.hp) / h.limits.hp));
  if (next.fp !== h.limits.fp) h.fp = (h.fp * next.fp) / h.limits.fp;
  h.limits = next;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const dot = (a: Point, b: Point, yaw: number) => (b.x - a.x) * Math.sin(yaw) + (b.z - a.z) * Math.cos(yaw);

const cutAngle = 1.28;

// Intersect the target's footprint with the blade fan. For a centre beyond
// either side, use the nearest point on that edge, including the outer corner.
function cutTarget(h: Hunt, p: Point, yaw: number, stage: number, assist = false) {
  const tip = cutTips[stage];
  const aim = Math.cos(h.intent === null ? .95 : .32);
  let best: Monster | undefined;
  let score = Infinity;
  for (const s of h.monsters) {
    if (!s.hp) continue;
    const d = distance(p, s);
    if (d > tip + s.stats.radius) continue;
    const forward = dot(p, s, yaw);
    if (forward < -0.001) continue;
    if (assist) {
      if (d < .01 || forward < d * aim) continue;
    } else {
      const side = Math.abs((s.x - p.x) * Math.cos(yaw) - (s.z - p.z) * Math.sin(yaw));
      const outside = side * Math.cos(cutAngle) - forward * Math.sin(cutAngle);
      const length = reach.cut + (tip - reach.cut) * (forward / Math.max(d, .001)) ** 2;
      const along = outside > 0 ? forward * Math.cos(cutAngle) + side * Math.sin(cutAngle) : d;
      if (Math.hypot(Math.max(0, outside), Math.max(0, along - length)) > s.stats.radius) continue;
    }
    // Prefer a body in line with the blade over a slightly closer bystander.
    const cost = d + (d - forward);
    if (cost < score) {
      best = s;
      score = cost;
    }
  }
  return best;
}

function begin(h: Hunt, player: Point, skill: boolean) {
  const cost = h.costs[skill ? "chord" : "cut"];
  if (cost > 0) {
    if (h.fp < cost) return;
    h.fp -= cost;
    h.recover = 1.6;
  }
  const stage = skill ? 3 : h.time <= h.comboUntil ? h.combo : 0;
  const rate = skill ? 1 : attackRates[h.attackSpeed];
  h.combo = skill ? 0 : (stage + 1) % 3;
  h.comboUntil = h.time + 0.91 / rate;
  // Follow the current input even when momentum is still carrying the body the other way.
  // Only assist cuts in front of us. Never turn a skill or pull a moving player off course.
  const aim = h.intent ?? h.facing;
  const target = skill ? undefined : cutTarget(h, player, aim, stage, true);
  const yaw = target ? Math.atan2(target.x - player.x, target.z - player.z) : aim;
  h.swing = {
    stage,
    rate,
    fromYaw: h.facing,
    yaw,
    age: 0,
    freeze: 0,
    contact: swingTiming[stage].contact,
    duration: swingTiming[stage].duration,
    landed: false,
  };
  h.started = true;
}

function hurt(h: Hunt, s: Monster, p: Point, power: number, pet: boolean) {
  // Keep the full hit for the HUD even when only one HP remains.
  const base = rollDamage(power, s.stats.defense, h.damageRandom);
  const critical = !pet && h.damageRandom() < h.limits.critChance;
  const damage = critical ? Math.round(base * 1.5) : base;
  s.hp = Math.max(0, s.hp - damage);
  s.hurt = 0.25;
  s.impact = Math.atan2(p.x - s.x, p.z - s.z) - s.yaw;
  if (s.hop) {
    s.hop = null;
    s.height = 0;
    s.bounce = s.species === "slime" ? 0.14 : 0;
  }
  s.aggro = true;
  if (!s.hp) {
    s.dead = 6;
    s.jump = null;
    s.rush = null;
  }
  h.hits.push({ source: pet ? "pet" : "player", x: s.x, z: s.z, target: s.id, damage, critical, fatal: !s.hp });
}

function strike(h: Hunt, swing: Swing, p: Point, hasPet: boolean) {
  let target: Monster | undefined;
  if (swing.stage === 3) {
    // The chord wave has its own fixed sector and one release frame.
    for (const s of h.monsters) {
      const d = distance(p, s);
      if (!s.hp || d > reach.chord || (d > .001 && dot(p, s, swing.yaw) < d * Math.cos(reach.sector))) continue;
      hurt(h, s, p, h.limits.skillDamage, false);
      // Keep a fatal contact for feedback, but send the pet to the closest survivor.
      if (!target || (s.hp && (!target.hp || d < distance(target, p)))) target = s;
    }
  } else {
    target = cutTarget(h, p, swing.yaw, swing.stage);
    if (!target && swing.graze?.hp) target = swing.graze;
    if (target) hurt(h, target, p, cutPower(h.limits.attack, swing.stage), false);
  }
  if (!target) return;
  h.impact = swing;
  swing.freeze = swing.stage >= 2 ? 0.065 : 0.032;
  if (hasPet && target.hp && h.time >= h.petReady && !h.pet) {
    h.pet = { id: target.id, due: h.time + petDelay };
    h.petReady = h.time + 1.15;
  }
}

// Idle hops have no splash. Reserve a landing before takeoff so neighbours
// don't choose the same patch of grass.
export const roamRadius = 2.35;
export const crouch = 0.15;
function wander(h: Hunt, s: Monster, p: Point, dt: number) {
  if (!s.hop) {
    s.rest -= dt;
    if (s.rest > 0) {
      if (s.species === "bell-lamb" && distance(s, p) < 6)
        s.yaw = lerpAngle(s.yaw, Math.atan2(p.x - s.x, p.z - s.z), 1 - Math.exp(-4 * dt));
      return;
    }
    // When Kordi steps onto a slime, one short hop may not clear the full gap.
    const clearance = Math.min(1.65, distance(s, p) + 0.45);
    for (let i = 0; i < 10; i++) {
      const angle = s.random() * 2 * Math.PI;
      const length = 0.78 + s.random() * 0.58;
      const to = { x: s.x + length * Math.sin(angle), z: s.z + length * Math.cos(angle) };
      if (distance(to, s.home) > roamRadius || distance(to, p) < clearance) continue;
      if (h.monsters.some(b => b !== s && b.hp && (distance(to, b) < 1.98 || (b.hop && distance(to, b.hop) < 1.98)))) continue;
      s.hop = { ...to, fromX: s.x, fromZ: s.z, age: 0, duration: length / s.stats.speed };
      break;
    }
    if (!s.hop) {
      s.rest = 0.28;
      return;
    }
  }

  const hop = s.hop;
  hop.age += dt;
  const yaw = Math.atan2(hop.x - hop.fromX, hop.z - hop.fromZ);
  const turn = yaw - s.yaw;
  s.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-12 * dt));
  const age = hop.age - crouch;
  if (age <= 0) return;
  const t = Math.min(1, age / hop.duration);
  s.x = hop.fromX + (hop.x - hop.fromX) * t;
  s.z = hop.fromZ + (hop.z - hop.fromZ) * t;
  if (s.species === "slime") s.height = 1.28 * t * (1 - t);
  if (t === 1) {
    s.hop = null;
    s.bounce = s.species === "slime" ? 0.15 : 0;
    s.rest = (s.species === "bell-lamb" ? 1.18 : .23) + s.random() * .87;
  }
}

// Landing and body contact share one recovery window, including simultaneous hits.
function hitPlayer(h: Hunt, s: Monster, p: Point) {
  if (h.invulnerable || h.down) return;
  const damage = Math.min(h.hp, s.stats.attack);
  h.hp -= damage;
  h.hits.push({ x: p.x, z: p.z, damage, target: -1, fatal: !h.hp, source: s.species });
  if (!h.hp) {
    h.down = Number.EPSILON;
    h.combo = h.comboUntil = 0;
    h.swing = h.buffer = h.pet = null;
    h.held = false;
    h.knockback.remaining = 0;
    return;
  }

  h.invulnerable = 1.1;
  // Fall back to a backward shove if the two centres coincide exactly.
  const d = distance(p, s);
  const push = Math.max(0.95, 1.65 - d);
  h.knockback.x = push * (d > 0.001 ? (p.x - s.x) / d : -Math.sin(h.facing));
  h.knockback.z = push * (d > 0.001 ? (p.z - s.z) / d : -Math.cos(h.facing));
  h.knockback.remaining = h.knockback.duration;
}

function moveMonster(s: Monster, dx: number, dz: number) {
  const x = s.x + dx, z = s.z + dz;
  if (s.species === "bell-lamb" && terrainBlocked(pastureTerrain, x, z, pastureHeight(x, z))) return false;
  s.x = x;
  s.z = z;
  return true;
}

// Commit to one line when the head drops. A sidestep or jump lets the lamb
// run past the original target. Stop at contact instead of pushing through it.
function chargeAhead(h: Hunt, s: Monster, p: Point, dt: number, airborne: number) {
  const rush = s.rush!;
  rush.age += dt;
  if (rush.age <= charge.windup) return;
  const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
  const step = Math.min(rush.remaining, charge.speed * Math.min(dt, rush.age - charge.windup));
  const along = (p.x - s.x) * dx + (p.z - s.z) * dz;
  const side = (p.x - s.x) * dz - (p.z - s.z) * dx;
  const clearance = reach.touch ** 2 - side ** 2;
  const entry = along - Math.sqrt(Math.max(0, clearance));
  const hit = airborne < .8 && clearance > 0 && along >= 0 && entry <= step;
  const travel = hit ? Math.max(0, entry) : step;
  const moved = moveMonster(s, dx * travel, dz * travel);
  rush.remaining -= travel;
  if (hit && moved) hitPlayer(h, s, p);
  if (!moved || hit || !rush.remaining) {
    s.rush = null;
    s.bounce = charge.recovery;
  }
}

function pursue(h: Hunt, s: Monster, p: Body, dt: number, airborne: number) {
  if (!s.hp) {
    const hidden = s.dead > formingTime;
    const remaining = Math.max(0, s.dead - dt);
    // Reset at the start of the visible return, discarding the last hit and jump pose.
    if (hidden && remaining <= formingTime) Object.assign(s, spawn(s.home.x, s.home.z, s.id, s.species));
    s.dead = remaining;
    if (!remaining) s.hp = s.stats.hp;
    return;
  }
  s.hurt = Math.max(0, s.hurt - dt);
  s.bounce = Math.max(0, s.bounce - dt);
  if (s.rush) return chargeAhead(h, s, p, dt, airborne);
  if (s.jump) {
    const j = s.jump;
    j.age += dt;
    if (j.age < windup) return;
    const t = Math.min(1, (j.age - windup) / flight);
    s.height = 4.8 * t * (1 - t);
    // Facing and the splash centre lock at windup. Even from point blank
    // range, land the body on the near edge so it clears the player.
    s.x = j.fromX + (j.x - 1.62 * Math.sin(s.yaw) - j.fromX) * t;
    s.z = j.fromZ + (j.z - 1.62 * Math.cos(s.yaw) - j.fromZ) * t;
    if (t < 1) return;
    s.jump = null;
    s.bounce = 0.28;
    if (distance(j, p) < reach.landing && airborne < 0.8) hitPlayer(h, s, p);
    return;
  }
  if (s.species === "bell-lamb" && s.bounce > 0) return;
  if (distance(p, s.home) > 7 || h.down) s.aggro = false;
  if (!s.aggro && distance(s, s.home) <= roamRadius) {
    wander(h, s, p, dt);
    return;
  }
  const goal = s.aggro ? p : s.home;
  const d = distance(s, goal);
  if (d > .01) {
    const heading = Math.atan2(goal.x - s.x, goal.z - s.z);
    if (s.species === "bell-lamb") {
      // Plant and turn after a missed charge before taking the next step or locking a new line.
      const turn = wrapAngle(heading - s.yaw);
      const limit = 8 * dt;
      if (Math.abs(turn) > limit) {
        s.yaw += Math.sign(turn) * limit;
        return;
      }
    }
    s.yaw = heading;
  } else if (!s.aggro) s.yaw = 0;
  if (s.species === "bell-lamb" && s.aggro && d <= charge.range && h.time >= s.next) {
    s.next = h.time + s.stats.interval;
    s.rush = { age: 0, remaining: d + 1.65 };
    h.bell = .32;
  } else if (s.species === "slime" && s.aggro && d <= 2.65 && h.time >= s.next) {
    s.next = h.time + s.stats.interval;
    s.jump = { fromX: s.x, fromZ: s.z, x: p.x, z: p.z, age: 0 };
  } else if (d > (s.aggro ? 1.65 : 0.01)) {
    const step = Math.min(dt * s.stats.speed, d) / d;
    moveMonster(s, (goal.x - s.x) * step, (goal.z - s.z) * step);
  }
}

export function restorePotion(h: Hunt, item: "health" | "focus") {
  if (h.down) return;
  const bar = item === "health" ? "hp" : "fp";
  h[bar] = Math.min(h.limits[bar], h[bar] + economy.potions[item].restore);
}

/** Only called after the account has confirmed consumption. Keep the encounter and position. */
export function reviveHere(h: Hunt) {
  h.down = 0;
  h.hp = h.limits.hp;
  h.fp = h.limits.fp;
  h.recover = 0;
  h.invulnerable = 1.1;
}

function advanceSwing(h: Hunt, swing: Swing, p: Point, dt: number, hasPet: boolean) {
  const previous = swing.age;
  // Poses, trail and collision share an animation clock. Hit stop uses real time.
  swing.age += Math.max(0, dt - swing.freeze) * swing.rate;
  swing.freeze = Math.max(0, swing.freeze - dt);
  if (swing.age <= swing.contact + 0.045 || previous < swing.contact) {
    const t = Math.min(1, swing.age / swing.contact);
    h.facing = lerpAngle(swing.fromYaw, swing.yaw, t * t * (3 - 2 * t));
  } else if (h.intent !== null) {
    h.facing = lerpAngle(h.facing, h.intent, 1 - Math.exp(-12 * dt));
  }

  const { lead, follow } = swingTiming[swing.stage];
  if (swing.age < swing.contact) {
    // Remember bodies crossed during the cut, never the wind-up.
    if (swing.stage !== 3 && swing.age >= swing.contact - lead)
      swing.graze = cutTarget(h, p, swing.yaw, swing.stage) ?? swing.graze;
    return;
  }
  if (!swing.landed) {
    const end = swing.contact + follow;
    if (swing.age <= end || previous < swing.contact) strike(h, swing, p, hasPet);
    swing.landed = !!h.impact || swing.stage === 3 || swing.age >= end;
    if (h.impact) {
      // Only spend this frame's excess on hit stop. A late hit must never rewind.
      const elapsed = (swing.age - Math.max(previous, swing.contact)) / swing.rate;
      const held = Math.min(swing.freeze, elapsed);
      swing.age -= held * swing.rate;
      swing.freeze -= held;
    }
  }
  if (swing.age >= swing.duration) h.swing = null;
}

/** Called once per frame. Consume the short-lived hit list before the next step. */
export function stepHunt(h: Hunt, dt: number, p: Body, airborne: number, hasPet: boolean) {
  h.hits.length = 0;
  h.started = false;
  h.bell = 0;
  h.impact = null;
  if (h.down) {
    h.buffer = null;
    h.down = Math.min(fallTime, h.down + dt);
    return;
  }
  h.time += dt;
  h.invulnerable = Math.max(0, h.invulnerable - dt);
  h.recover = Math.max(0, h.recover - dt);
  if (!h.recover) h.fp = Math.min(h.limits.fp, h.fp + dt * 2);
  if (!h.swing && (h.held || h.buffer)) {
    begin(h, p, h.buffer === "chord");
    h.buffer = null;
  }
  if (h.swing) advanceSwing(h, h.swing, p, dt, hasPet);
  if (!hasPet) h.pet = null;
  if (h.pet && h.time >= h.pet.due) {
    const s = h.monsters[h.pet.id];
    if (s.hp && distance(s, p) < 6) hurt(h, s, p, hunter.petDamage, true);
    h.pet = null;
  }
  for (const s of h.monsters) {
    const x = s.x, z = s.z;
    pursue(h, s, p, dt, airborne);
    if (s.hp && s.species === "bell-lamb") {
      const before = s.travel;
      s.travel += Math.hypot(s.x - x, s.z - z);
      if (s.hop && Math.floor(before / 1.75) !== Math.floor(s.travel / 1.75))
        h.bell = .11 * Math.max(0, 1 - distance(s, p) / 9);
    }
  }
  // Keep the silhouettes apart on landing. Only move live pursuing actors,
  // never a telegraph, its locked destination, or a passive bystander.
  for (const a of h.monsters) {
    if (!a.aggro || a.jump || a.rush || !a.hp) continue;
    for (const b of h.monsters) {
      if (b.id >= a.id || !b.hp || b.jump || b.rush || !b.aggro) continue;
      const d = distance(a, b);
      if (d >= 1.95) continue;
      const shift = Math.min(dt * 2.5, (1.95 - d) / 2);
      const x = d ? (shift * (a.x - b.x)) / d : shift;
      const z = d ? (shift * (a.z - b.z)) / d : 0;
      moveMonster(a, x, z);
      moveMonster(b, -x, -z);
    }
  }

  // Touching a live monster never starts pursuit. A leaping attack only
  // hits on landing, so Kordi can still run under it or jump over it.
  if (airborne >= 0.8 || h.invulnerable || h.down) return;
  for (const s of h.monsters) {
    if (!s.hp || s.rush || (s.jump && s.jump.age >= windup)) continue;
    if (distance(s, p) < reach.touch) {
      hitPlayer(h, s, p);
      break;
    }
  }
}
