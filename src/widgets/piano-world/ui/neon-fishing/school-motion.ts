import { hash } from "../../engine/island";
import { lerpAngle, wrapAngle } from "../../engine/physics";
import { LONG_BODY_SIZE } from "../../lib/feeding-motion";
import type { Glide } from "./flying-fish";

type Point = { x: number; z: number };
type Water = (p: Point) => boolean;

type Detour = { heading: number; remaining: number };
export type TurnState = { longBody?: boolean; detour?: Detour; centre?: Point; heading?: number; yawRate?: number; tailBank?: number };

// Use the displayed specimen's length so every species gains inertia as it grows.
export function turnWeight(size: number) {
  const t = Math.max(0, Math.min(1, (size - LONG_BODY_SIZE) / (3.5 - LONG_BODY_SIZE)));
  return t * t * (3 - 2 * t);
}

/** A longer fish takes more time to pass a steering impulse down to the tail. */
export function followTurn(state: { tailBank?: number }, bank: number, size: number, dt: number) {
  const lag = .075 + .085 * size;
  const previous = state.tailBank ?? 0;
  state.tailBank = bank + (previous - bank) * Math.exp(-dt / lag);
  return state.tailBank;
}

/** Accelerate into a bank, keeping the turn direction across the ±π seam. */
export function swimHeading(state: TurnState, target: number, dt: number, size: number, alarm: number) {
  const start = state.heading ?? target;
  const step = Math.min(.08, Math.max(0, dt));
  const speed = state.yawRate ?? 0;
  const weight = state.longBody === false ? 0 : turnWeight(size);
  const agile = 3.35 + 2.4 * alarm;
  const heavy = 2.67 + .42 * alarm;
  const limit = Math.min(5, (agile + (heavy - agile) * weight) / Math.sqrt(Math.max(.5, size)));
  let angle = wrapAngle(target - start);
  if (Math.abs(angle) > 2.8 && Math.abs(speed) > .01) angle = Math.sign(speed) * Math.abs(angle);
  const goal = Math.max(-limit, Math.min(limit, angle * (6 - 2.9 * weight)));
  const response = (13 + alarm * 8) * (1 - .62 * weight);
  state.yawRate = speed + (goal - speed) * (1 - Math.exp(-step * response));
  state.heading = start + step * state.yawRate;
  return state.heading;
}

export function makeFollowers(seed: number) {
  const start = hash(seed, 9) * Math.PI * 2;
  return Array.from({ length: 2 + Math.floor(hash(seed, 8) * 3) }, (_, i) => ({
    bearing: start + i * 2.4,
    phase: hash(seed, i + 1) * Math.PI * 2,
    lag: 85 + i * 93 + hash(seed, i + 5) * 67,
    speed: .72 + hash(seed, i + 12) * .61,
    size: .61 + hash(seed, i + 16) * .24,
    glide: undefined as Glide | undefined,
    detour: undefined as Detour | undefined,
    heading: NaN, bank: 0, tailBank: 0, course: NaN, x: 0, z: 0, pace: 0,
    next: { x: 0, z: 0 },
  }));
}

type Follower = ReturnType<typeof makeFollowers>[number];

// Keep the chosen side of an obstacle until the body has moved clear.
// Test the whole turn, including behind a fish wedged in a concave corner.
function avoidShore(state: { detour?: Detour }, from: Point, sample: Point, heading: number,
  side: number, reach: number, water: Water) {
  function open(angle: number, length: number) {
    sample.x = from.x + Math.sin(angle) * length;
    sample.z = from.z + Math.cos(angle) * length;
    return water(sample);
  }
  const active = state.detour;
  if (active && active.remaining > 0 && open(active.heading, Math.min(.12, active.remaining))) return active;
  state.detour = undefined;
  if (open(heading, reach)) return;
  for (let i = 1; i <= 12; i++) {
    const angle = heading + (i % 2 ? side : -side) * Math.ceil(i / 2) * (Math.PI / 6);
    if (!open(angle, reach) || !open(angle, reach * .5)) continue;
    return state.detour = { heading: angle, remaining: reach };
  }
}

// Only the first pose is placed relative to the lead. From then on every
// fish swims forward in world space, including when the school reverses.
export function steer(m: Follower, group: Follower[], lead: Point, heading: number,
  dt: number, time: number, scatter: number, reduced: boolean, water: Water) {
  const { phase, lag, speed, bearing, next } = m;
  const dx = lead.x - m.x, dz = lead.z - m.z;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(m.heading) || distance > 3.5 || reduced) {
    m.detour = undefined;
    m.heading = m.course = heading;
    m.pace = 0;
    for (let i = 0; i < 8; i++) {
      const angle = bearing + i * .79;
      const radius = .47 + lag * .001;
      next.x = lead.x + Math.sin(angle) * radius;
      next.z = lead.z + Math.cos(angle) * radius;
      if (water(next)) {
        m.x = next.x;
        m.z = next.z;
        return;
      }
    }
    m.x = lead.x;
    m.z = lead.z;
    return;
  }

  const step = Math.min(dt, .066);
  const t = time * speed + phase;
  const coast = .5 + .5 * Math.sin(t * 2.1 + Math.sin(t * .78));
  m.course = lerpAngle(m.course, heading, 1 - Math.exp(-step * 770 / lag));
  const aim = m.course + .39 * Math.sin(t * 1.24);
  const pull = Math.min(2.2, (distance - .58) * 2.4) / Math.max(.08, distance);
  let vx = Math.sin(aim) * .53 + dx * pull + scatter * Math.sin(bearing) * 2;
  let vz = Math.cos(aim) * .53 + dz * pull + scatter * Math.cos(bearing) * 2;
  // Steer around a crossing leader instead of fading out at close range.
  if (distance < .62) {
    const side = Math.sin(bearing) < 0 ? -1 : 1;
    const evade = (.62 - distance) * 3;
    vx += Math.cos(heading) * side * evade;
    vz -= Math.sin(heading) * side * evade;
  }
  for (const other of group) {
    if (other === m || !Number.isFinite(other.heading)) continue;
    const x = m.x - other.x, z = m.z - other.z;
    const d = Math.hypot(x, z);
    const space = .36 * (other.size + m.size);
    if (d >= space) continue;
    const repel = (space - d) * 4.5 / Math.max(.02, d);
    vx += x * repel;
    vz += z * repel;
  }
  const detour = avoidShore(m, m, next, m.heading, Math.sin(bearing) < 0 ? -1 : 1, .26, water);
  const turn = wrapAngle((detour?.heading ?? Math.atan2(vx, vz)) - m.heading);
  const limit = step * (3.3 + speed + scatter * 3);
  m.heading += Math.max(-limit, Math.min(limit, turn));
  const pace = (.18 + coast * .37) * speed + Math.max(0, distance - .78) * .98 + scatter * .86;
  m.pace += (pace * Math.max(.12, Math.cos(turn)) - m.pace) * (1 - Math.exp(-step * 8));
  const x = Math.sin(m.heading), z = Math.cos(m.heading);
  const travel = m.pace * step;
  next.x = m.x + x * travel;
  next.z = m.z + z * travel;
  if (water(next)) {
    m.x = next.x;
    m.z = next.z;
    if (detour) detour.remaining -= travel;
  } else {
    m.pace *= Math.exp(-step * 12);
  }
}

// The world-clock route can reverse before a long body has finished banking.
// Steer towards a lookahead point and carry momentum through the bend
// within a speed budget. Never translate tail-first or snap the heading.
export function trackSwim(state: TurnState, point: Point, course: number, dt: number, size: number,
  alarm: number, water: Water) {
  const prev = state.centre;
  if (!prev || dt > .5) {
    state.centre = { x: point.x, z: point.z };
    state.detour = undefined;
    state.heading = course;
    state.yawRate = 0;
    return course;
  }
  const dx = point.x - prev.x, dz = point.z - prev.z;
  const distance = Math.hypot(dx, dz);
  // Pursue a point ahead of the route, not the point we just passed.
  // Otherwise steering chases its own wake when the route doubles back.
  const length = Math.min(4.5, Math.max(.55, size));
  const weight = state.longBody === false ? 0 : turnWeight(size);
  const lead = Math.min(1.28 - .23 * weight, .52 * length);
  // After rounding a rock the route can be behind the body. Steer back
  // across the route, without chasing the old position in another circle.
  const behind = Math.min(0, dx * Math.sin(course) + dz * Math.cos(course));
  const ahead = lead - behind * weight;
  let aim = Math.atan2(dx + ahead * Math.sin(course), dz + ahead * Math.cos(course));
  const urge = Math.min(1, distance * 1.25 + alarm);
  const before = state.heading ?? course;
  // Begin rounding the reef before the centre reaches it. A route close
  // to the boundary may briefly reverse as the water mask clips a chase.
  const probe = Math.min(.55 - .32 * weight, lead * .7);
  const detour = avoidShore(state, prev, point, before, (state.yawRate ?? 0) < 0 ? -1 : 1, probe, water);
  if (detour) aim = detour.heading;
  point.x = prev.x + dx;
  point.z = prev.z + dz;
  const heading = swimHeading(state, aim, dt, size, urge);
  const turn = Math.abs(heading - before);
  const alignment = Math.cos(aim - heading);
  const forward = (dx * Math.sin(heading) + dz * Math.cos(heading)) / Math.max(distance, .001);
  if (detour) {
    const stride = Math.min(detour.remaining, Math.min(dt, .08) * (.65 + urge) * Math.max(0, alignment));
    point.x = prev.x + Math.sin(heading) * stride;
    point.z = prev.z + Math.cos(heading) * stride;
    if (water(point)) {
      prev.x = point.x;
      prev.z = point.z;
      detour.remaining -= stride;
    } else {
      point.x = prev.x;
      point.z = prev.z;
    }
    return heading;
  }
  if (alignment < .95 || Math.abs(state.yawRate ?? 0) > .65 || (distance > .015 && forward < .94)) {
    // Couple yaw to forward travel. The radius opens up as the fish
    // straightens, then the normal pursuit takes over without a sideways snap.
    const step = Math.min(.08, dt);
    const glide = Math.min(distance, step * (1 + urge)) * Math.max(0, forward);
    const stride = Math.min(step * (1.12 + urge),
      turn * length * (.13 + .065 * Math.max(0, alignment)) + glide);
    const mid = (before + heading) * .5;
    point.x = prev.x + Math.sin(mid) * stride;
    point.z = prev.z + Math.cos(mid) * stride;
    if (water(point)) {
      prev.x = point.x;
      prev.z = point.z;
      return heading;
    }
    point.x = prev.x + dx;
    point.z = prev.z + dz;
  }
  advanceCentre(state, point, heading, dt, urge, water);
  return heading;
}

export function advanceCentre(state: TurnState, point: Point, heading: number, dt: number, urge: number, water: Water) {
  const prev = state.centre;
  if (!prev) {
    state.centre = { ...point };
    return;
  }
  const dx = point.x - prev.x, dz = point.z - prev.z;
  const distance = Math.hypot(dx, dz);
  const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
  const alignment = forward / Math.max(1e-7, distance);
  if (distance > 0) {
    const brake = Math.max(0, Math.min(1, (alignment - .52) / .38));
    const step = Math.min(1, (2.2 + urge * 2.6) * Math.min(dt,.08) / distance) * brake;
    point.x = prev.x + dx * step;
    point.z = prev.z + dz * step;
    if (step > 0 && !water(point)) {
      // Follow the edge of a rock instead of getting stuck trying to cut across it.
      point.x = prev.x;
      point.z = prev.z;
      const stride = distance * step;
      for (let i = 1; i <= 6; i++) {
        const angle = heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .42;
        const x = Math.sin(angle), z = Math.cos(angle);
        if (x*dx + z*dz <= 0) continue;
        const next = { x: prev.x + stride*x, z: prev.z + stride*z };
        if (!water(next)) continue;
        point.x = next.x;
        point.z = next.z;
        break;
      }
    }
    prev.x = point.x;
    prev.z = point.z;
  }
}
