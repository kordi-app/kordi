import { wrapAngle } from "../../engine/physics";
import type { TurnState } from "./school-motion";

type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Start at the last rendered centre, which can trail the clock route around
 * a rock. Only the final pose pins the mouth to the hook.
 */
export function feedingTurn(
  source: Point & TurnState, target: Point, via: Point | null | undefined,
  size: number, lateral: number, forward: number, travelMs: number,
) {
  const start = source.centre ?? source;
  const heading = source.heading ?? bearing(start, via ?? target);
  const turn = wrapAngle(bearing(via ?? start, target) - heading);
  const lip = size * forward;
  const side = size * lateral;
  // The encounter already budgets the entire turn before the first tap.
  const duration = Math.max(1, travelMs);
  const final = heading + turn;
  const end = {
    x: target.x - lip * Math.sin(final) - side * Math.cos(final),
    z: target.z - lip * Math.cos(final) + side * Math.sin(final),
    heading: final,
  };
  const from = { x: start.x, z: start.z, heading };
  const first = via ? distance(from, via) : 0;
  const split = via ? Math.max(.2, Math.min(.8, first / Math.max(.001, first + distance(via, end)))) : 1;
  const corner = via && { ...via, heading: heading + turn * ease(split) };
  return { from, corner, split, end, duration };
}

export type FeedingTurn = ReturnType<typeof feedingTurn>;

/** Steer continuously through a waypoint, then ease the centre to a stop. */
export function feedingStep(plan: FeedingTurn, elapsed: number) {
  const { from, corner, split, end, duration } = plan;
  const u = Math.max(0, Math.min(1, elapsed / duration));
  const second = corner && u >= split;
  const a = second ? corner : from;
  const b = corner && !second ? corner : end;
  const span = second ? 1 - split : split;
  const t = (second ? u - split : u) / span;
  const reach = Math.min(distance(a, b) + .4 * Math.abs(b.heading - a.heading), duration * span * .002);
  const start = reach * t * (1 - t) ** 2;
  const finish = reach * t * t * (1 - t) * (b === end ? 1 - t * t : 1);
  const angle = end.heading - from.heading;
  return {
    x: a.x + (b.x - a.x) * ease(t) + start * Math.sin(a.heading) - finish * Math.sin(b.heading),
    z: a.z + (b.z - a.z) * ease(t) + start * Math.cos(a.heading) - finish * Math.cos(b.heading),
    heading: from.heading + angle * ease(u),
    yawRate: 6000 * angle * u * (1 - u) / duration,
    contact: ease(u),
    anchor: a,
  };
}
