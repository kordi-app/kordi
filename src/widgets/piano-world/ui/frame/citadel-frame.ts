import { cargo, freight, KEEP } from "../../engine/citadel";
import { placePlayer } from "../../engine/player";
import { debugSeam } from "../../lib/debug-seam";
import { worldNow } from "../../world-clock";
import type { RegionFrame } from "./region-frames";

export function citadelFrame(): RegionFrame {
  let carried = false;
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
      const { s, lift } = ctx;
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
    },
  };
}
