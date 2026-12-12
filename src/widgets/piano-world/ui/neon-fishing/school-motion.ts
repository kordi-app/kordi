import { hash } from "../../engine/island";
import { lerpAngle, wrapAngle } from "../../engine/physics";

type Point = { x: number; z: number };
type Water = (p: Point) => boolean;

export type TurnState = { heading?: number; yawRate?: number; tailBank?: number };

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
  const limit = Math.min(5, 3.35 / Math.sqrt(Math.max(.5, size))) + 4 * alarm;
  let angle = wrapAngle(target - start);
  if (Math.abs(angle) > 2.8 && Math.abs(speed) > .01) angle = Math.sign(speed) * Math.abs(angle);
  const goal = Math.max(-limit, Math.min(limit, angle * 6));
  state.yawRate = speed + (goal - speed) * (1 - Math.exp(-step * (13 + alarm*8)));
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
    heading: NaN, bank: 0, tailBank: 0, course: NaN, x: 0, z: 0, pace: 0,
    next: { x: 0, z: 0 },
  }));
}

type Follower = ReturnType<typeof makeFollowers>[number];

// Only the first pose is placed relative to the lead. From then on every
// fish swims forward in world space, including when the school reverses.
export function steer(m: Follower, group: Follower[], lead: Point, heading: number,
  dt: number, time: number, scatter: number, reduced: boolean, water: Water) {
  const { phase, lag, speed, bearing, next } = m;
  const dx = lead.x - m.x, dz = lead.z - m.z;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(m.heading) || distance > 3.5 || reduced) {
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
  const turn = wrapAngle(Math.atan2(vx, vz) - m.heading);
  const limit = step * (3.3 + speed + scatter * 3);
  m.heading += Math.max(-limit, Math.min(limit, turn));
  const pace = (.18 + coast * .37) * speed + Math.max(0, distance - .78) * .98 + scatter * .86;
  m.pace += (pace * Math.max(.12, Math.cos(turn)) - m.pace) * (1 - Math.exp(-step * 8));
  const x = Math.sin(m.heading), z = Math.cos(m.heading);
  const travel = m.pace * step;
  next.x = m.x + x * (travel + .12);
  next.z = m.z + z * (travel + .12);
  if (!water(next)) {
    m.heading = lerpAngle(m.heading, Math.atan2(dx, dz), 1 - Math.exp(-step * 8));
    m.pace *= .6;
    return;
  }
  next.x = m.x + x * travel;
  next.z = m.z + z * travel;
  if (water(next)) {
    m.x = next.x;
    m.z = next.z;
  }
}
