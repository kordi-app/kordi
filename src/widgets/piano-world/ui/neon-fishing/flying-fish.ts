import type { CastTarget } from "../../fishing-target";

export type Glide = {
  start: number;
  duration: number;
  from: CastTarget;
  dx: number;
  dz: number;
  height: number;
};

type Swimmer = CastTarget & {
  heading: number;
  lag: number;
  size: number;
  pace: number;
  glide?: Glide;
};

// Launch in a staggered wave. The catchable leader keeps its original route.
// An airborne follower must clear the full span and rejoin without a teleport.
export function advanceGlide(member: Swimmer, lead: CastTarget, phase: number, now: number,
  dt: number, water: (point: CastTarget) => boolean, enabled: boolean) {
  if (!enabled || dt > .5) {
    member.glide = undefined;
    return false;
  }
  if (!member.glide) {
    const cycle = (now + phase * 1.73 - member.lag * .0016) / 12;
    if ((cycle - Math.floor(cycle)) * 12 >= dt || !Number.isFinite(member.heading)) return false;
    const length = 1.15 + member.size * 1.5;
    const dx = Math.sin(member.heading) * length, dz = Math.cos(member.heading) * length;
    if (Math.hypot(member.x + dx - lead.x, member.z + dz - lead.z) > 2.85) return false;
    for (let i = 1; i <= 10; i++) {
      if (!water({ x: member.x + dx * i / 10, z: member.z + dz * i / 10 })) return false;
    }
    const duration = .52 + member.size * .4;
    member.glide = { start: now, duration, dx, dz, height: 9.8 * duration * duration / 8,
      from: { x: member.x, z: member.z } };
  }
  const { from, dx, dz, start, duration } = member.glide;
  const t = Math.min(1, Math.max(0, (now - start) / duration));
  member.x = from.x + dx * t;
  member.z = from.z + dz * t;
  if (t === 1) {
    member.glide = undefined;
    member.pace = 1.15;
  }
  return true;
}
