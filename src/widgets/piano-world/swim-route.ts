import type { CastTarget } from "./fishing-target";
import { streamSection } from "./engine/island";
import { seaDepth } from "./engine/water";
import { FISH, type Fish } from "./lib/fishing-catalog";

type Water = (point: CastTarget) => boolean;
type Profile = (typeof FISH)[Fish];
type Pose = CastTarget & { facing: number };
export const MAX_TRAVEL = 14;
// The longest patrol plus the furthest possible feeding radius in rain.
export const SCAN_RADIUS = MAX_TRAVEL + 11;

// Mirrored by SwimRoute.java. The home cell identifies a fish, not its current position.
function reach(p: Profile) {
  if (p.habitat === "riffle") return 6 * p.roam;
  if (p.role === "shelter") return 3.5 * p.roam;
  if (p.role === "sand" || p.habitat === "sand" && p.role !== "school") return 3 * p.roam;
  if (p.habitat === "reef") return 3.8 * p.roam;
  if (p.role === "hunter" || p.cm >= 170) return 11 * p.roam;
  return (p.role === "school" ? 8 : 6) * p.roam;
}

export function routeRange(fish: Fish, chase: boolean) {
  return Math.min(MAX_TRAVEL, reach(FISH[fish]) * 1.22 + (chase ? 1.45 : 0));
}

export type SwimRoute = ReturnType<typeof swimRoute>;

// Keep the original resident and its travel budget. Outside its preferred
// band, give it more room to patrol on the suitable side of the slope.
function depthBias(p: Profile, depth: number) {
  if (p.minShore >= 5.5) return Math.max(0, 12 - depth);
  const limit = p.habitat === "open" ? 16 : p.minShore >= 3.5 ? 13 : 9;
  return Math.min(0, limit - depth);
}

export function swimRoute(home: CastTarget & { facing: number }, fish: Fish, seed: number, water: Water) {
  const p = FISH[fish];
  const creek = p.habitat === "riffle";
  const length = reach(p);
  let bias = creek ? 0 : depthBias(p, seaDepth(home.x, home.z));
  const angle = length > 4 ? .32 * Math.sin(home.facing) : home.facing;
  let ax = creek ? 0 : Math.cos(angle), az = creek ? 1 : Math.sin(angle);
  const channel = creek ? streamSection(home.z).x : 0;
  // Stop the route before reaching a rock. Do this once per school, not per frame.
  function extent(sign: number, axisX: number, axisZ: number) {
    let end = 0;
    for (let i = 1; i <= Math.ceil(length * 5); i++) {
      const d = sign * Math.min(length, i / 5);
      const z = home.z + axisZ * d;
      const x = home.x + axisX * d + (creek ? streamSection(z).x - channel : 0);
      if ((creek && Math.hypot(x-home.x, z-home.z) > length + 1e-8) || !water({ x, z })) break;
      end = d;
    }
    return end;
  }
  let hi = 0;
  if (bias) {
    const { x, z } = home;
    const dx = seaDepth(x + 1, z) - seaDepth(x - 1, z);
    const dz = seaDepth(x, z + 1) - seaDepth(x, z - 1);
    const preferred = Math.atan2(bias * dz, bias * dx) + .45 * Math.sin(home.facing);
    hi = extent(1, Math.cos(preferred), Math.sin(preferred));
    // Keep the original patrol if there is no room to turn on the slope.
    if (hi >= p.rockRadius) {
      ax = Math.cos(preferred);
      az = Math.sin(preferred);
    } else bias = 0;
  }
  if (!bias) hi = extent(1, ax, az);
  const lo = extent(-1, ax, az) * (1 - .8 * Math.min(hi, Math.abs(bias)) / length);
  const half = (hi-lo)/2;
  const width = Math.min(creek ? .54 : 1.9, length * .22, .15 + half * .46);
  const period = Math.round(1000 * (29 + (seed & 15) + half * (p.role === "hunter" ? 3.2 : 4.7)));
  return { x: home.x, z: home.z, creek, channel, ax, az, half, mid: (hi+lo)/2, width, period,
    phase: ((seed >>> 8) & 255) / 255 * 2 * Math.PI, rest: p.role === "shelter" || p.role === "sand" };
}

// A second clock varies speed and the return lane on successive passes.
function station(r: SwimRoute, now: number, out: Pose) {
  const wave = now % 97300 / 97300 * 2 * Math.PI + r.phase;
  const cycle = now % r.period / r.period * 2 * Math.PI + r.phase;
  const a = cycle + .17 * Math.sin(wave) + (r.rest ? .84 : .23) * Math.sin(cycle);
  const along = r.mid + r.half * Math.sin(a);
  const cross = r.width * (.77 * Math.cos(a) + .23 * Math.sin(2*a + wave));
  const z = r.z + r.az * along;
  out.x = r.x + r.ax * along + (r.creek ? streamSection(z).x - r.channel : 0) - r.az * cross;
  out.z = z + r.ax * cross;
  return along;
}

export type Pursuer = { other: SwimRoute; fleeing: boolean; phase: number };
export function pursuit(chase: Pick<Pursuer, "phase" | "fleeing">, now: number) {
  const t = ((now + chase.phase * 1000 - (chase.fleeing ? 260 : 0)) % 12000 + 12000) % 12000;
  return t < 3600 ? Math.sin(Math.PI * t / 3600) ** 2 : 0;
}

export function schoolAlarm(chase: Pursuer, now: number, lead: CastTarget, scratch: Pose) {
  const burst = pursuit(chase, now);
  if (!burst) return 0;
  station(chase.other, now, scratch);
  const distance = Math.hypot(lead.x - scratch.x, lead.z - scratch.z);
  return burst * Math.min(1, Math.max(0, 5.6 - distance));
}

function position(r: SwimRoute, now: number, chase: Pursuer | undefined, water: Water, out: Pose) {
  const along = station(r, now, out);
  const x = out.x, z = out.z;
  const burst = chase && pursuit(chase, now);
  if (chase && burst) {
    station(chase.other, now, out);
    const dx = out.x-x, dz = out.z-z, d = Math.hypot(dx,dz);
    const step = (chase.fleeing ? -1 : 1) * burst * Math.min(1.45, d*.52, Math.max(0, 5.6-d)) / Math.max(.01,d);
    out.x = x + step * dx;
    out.z = z + step * dz;
  }
  // Check the short lateral stroke and lunge from the surveyed centreline.
  const cz = r.z + r.az * along;
  const cx = r.x + r.ax * along + (r.creek ? streamSection(cz).x - r.channel : 0);
  const dx = out.x-cx, dz = out.z-cz;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx,dz)*5));
  for (let i = 1; i <= steps; i++) {
    out.x = cx + dx*i/steps;
    out.z = cz + dz*i/steps;
    if (water(out)) continue;
    let lo = (i-1)/steps, hi = i/steps;
    for (let j = 0; j < 6; j++) {
      const t = (lo+hi)*.5;
      out.x = cx + dx*t;
      out.z = cz + dz*t;
      if (water(out)) lo = t;
      else hi = t;
    }
    out.x = cx + dx*lo;
    out.z = cz + dz*lo;
    if (!water(out)) {
      // A narrow obstruction between samples must not send a fish back to its home.
      const previous = Math.trunc(along*5)/5;
      out.z = r.z + r.az*previous;
      out.x = r.x + r.ax*previous + (r.creek ? streamSection(out.z).x - r.channel : 0);
    }
    break;
  }
}

export function routePose(r: SwimRoute, now: number, chase: Pursuer | undefined, water: Water, out: Pose) {
  position(r, now + 80, chase, water, out);
  const x = out.x, z = out.z;
  position(r, now, chase, water, out);
  out.facing = Math.atan2(x-out.x, z-out.z);
  return out;
}
