import { cargo, climbs, freight, KEEP } from "../../engine/citadel";
import { placePlayer } from "../../engine/player";
import { debugSeam } from "../../lib/debug-seam";
import { worldNow } from "../../world-clock";
import type { RegionFrame } from "./region-frames";

export function citadelFrame(): RegionFrame {
  let carried = false;
  let latch = false;
  let climbing: { x: number; z: number; y: number; end: number } | null = null;
  return {
    enter() {
      cargo.enterFallsTrail(true, undefined, worldNow());
    },
    before({ s, lift }) {
      cargo.advanceFallsLift(lift, worldNow());
      carried = cargo.rideFallsLift(s.pos, !s.airborne);
      if (carried) s.restY = s.pos.y;
    },
    after(ctx) {
      const { s, lift, dt } = ctx;
      const p = s.pos;
      const car = cargo.fallsLift;
      if (debugSeam) {
        debugSeam.lift = {
          y: car.y,
          startedAt: car.trip.startedAt,
          shared: !!lift,
          nextAt: car.trip.startedAt + freight.durationMs + freight.dwellMs,
          lower: 0,
          upper: 0,
        };
      }
      if (climbing) {
        const c = climbing;
        c.y += Math.sign(c.end - c.y) * Math.min(dt * 4.8, Math.abs(c.end - c.y));
        placePlayer(s, c.x, c.y, c.z);
        if (Math.abs(c.end - c.y) < 0.001) climbing = null;
        return;
      }
      if (p.y < -2) {
        const { x, y, z } = KEEP.entry;
        placePlayer(s, x, y, z);
        ctx.sendPositionNow = true;
        return;
      }
      if (s.airborne) return;
      if (carried && car.direction && lift && Math.hypot(p.x - freight.x, p.z - freight.z) < freight.radius) {
        ctx.ride = car.trip.startedAt;
      }
      const ladder = climbs.find(
        ({ bottom, top }) =>
          Math.hypot(p.x - bottom.x, p.z - bottom.z) < 1.1 &&
          (Math.abs(top - p.y) < 0.3 || Math.abs(p.y - bottom.y) < 0.3),
      );
      if (!ladder) latch = false;
      else if (!latch) {
        latch = true;
        climbing = { ...ladder.bottom, y: p.y, end: Math.abs(p.y - ladder.top) < 0.3 ? ladder.bottom.y : ladder.top };
      }
    },
  };
}
