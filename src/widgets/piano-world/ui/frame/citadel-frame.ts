import { readStored, writeStored } from "@/shared/lib/storage";
import { cargo, climbs, freight, KEEP, keepState, seals, ways, type Way } from "../../engine/citadel";
import { placePlayer } from "../../engine/player";
import type { LiftChannel, LiftTrip } from "../../engine/falls-lift";
import { debugSeam } from "../../lib/debug-seam";
import { worldNow } from "../../world-clock";
import type { RegionFrame } from "./region-frames";

const LOCAL = "world.citadel-ways";
const VISITS = "world.citadel-seals";
const TRIP = "world.citadel-trip";
const near = (p: { x: number; z: number }, q: { x: number; z: number }) =>
  Math.abs(p.x - q.x) < 1.2 && Math.hypot(p.x - q.x, p.z - q.z) < 1.1;

export function citadelFrame(): RegionFrame {
  let previous: LiftChannel | null = null;
  let carried = false,
    holding = 0,
    latch = false;
  let last: Way | null = null;
  let climbing: { x: number; z: number; y: number; end: number } | null = null;
  return {
    enter() {
      const offline = readStored<string[]>(LOCAL, []);
      const visits = readStored<number[]>(VISITS, []);
      keepState.open = new Set(Array.isArray(offline) ? offline : []);
      keepState.found = new Set(Array.isArray(visits) ? visits : []);
      for (const key of ways) keepState.progress[key] = Number(keepState.open.has(key));
      const saved = readStored<LiftTrip | null>(TRIP, null);
      cargo.enterFallsTrail(true, saved && Number.isFinite(saved.startedAt) ? saved : undefined, worldNow());
    },
    before({ s, lift, dt }) {
      if (lift?.ways) {
        keepState.open = lift.ways;
        if (lift !== previous) for (const key of ways) keepState.progress[key] = Number(lift.ways.has(key));
      }
      previous = lift;
      for (const key of ways) {
        const fraction = keepState.progress[key];
        if (keepState.open.has(key))
          keepState.progress[key] = Math.min(1, fraction + dt * (key === "bridge" ? 0.55 : 1.15));
      }
      cargo.advanceFallsLift(lift, worldNow());
      carried = keepState.open.has("lift") && cargo.rideFallsLift(s.pos, !s.airborne);
      if (carried) s.restY = s.pos.y;
    },
    after(ctx) {
      const { s, lift, dt, fx, now } = ctx;
      const p = s.pos;
      const car = cargo.fallsLift;
      if (debugSeam) {
        debugSeam.citadel = { ways: [...keepState.open], found: keepState.found.size, shared: !!lift };
        debugSeam.lift = {
          y: car.y,
          startedAt: car.trip.startedAt,
          shared: !!lift,
          nextAt: car.trip.nextAt ?? 0,
          lower: cargo.liftPads.lower,
          upper: cargo.liftPads.upper,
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
      if (keepState.open.has("lift")) {
        const on = carried && !s.airborne && Math.hypot(p.x - freight.x, p.z - freight.z) < freight.radius;
        const event = cargo.stepLiftPads(p, !s.airborne, dt, now, on);
        if (on && car.direction && lift) ctx.ride = car.trip.startedAt;
        if (event) {
          if (!lift) writeStored(TRIP, car.trip);
          fx?.ripple(p.x, p.y + 0.08, p.z, "#ffcf70");
        }
      }
      if (s.airborne) return;
      const key =
        ways.find((k) => {
          const pad = KEEP.switches[k];
          return !keepState.open.has(k) && Math.abs(p.y - pad.y) < 0.32 && near(p, pad);
        }) ?? null;
      if (key !== last) {
        holding = 0;
        last = key;
        ctx.sendPositionNow = true;
      }
      if (key && (holding += dt) > 0.15) {
        holding = -0.32;
        if (lift) lift.openWay?.(key);
        else {
          keepState.open.add(key);
          writeStored(LOCAL, [...keepState.open]);
        }
        fx?.ripple(p.x, p.y + 0.12, p.z, "#ffe08b");
      }
      const ladder = climbs.find(
        (c) => near(p, c.bottom) && (Math.abs(c.top - p.y) < 0.3 || Math.abs(p.y - c.bottom.y) < 0.3),
      );
      if (!ladder) latch = false;
      else if (!latch && keepState.progress[ladder.way] > 0.98) {
        latch = true;
        climbing = { ...ladder.bottom, y: p.y, end: Math.abs(p.y - ladder.top) < 0.3 ? ladder.bottom.y : ladder.top };
      }
      for (const [i, q] of seals.entries()) {
        if (keepState.found.has(i) || Math.abs(p.y - q.y) > 0.45 || !near(p, q)) continue;
        keepState.found.add(i);
        writeStored(VISITS, [...keepState.found]);
        fx?.confetti(q.x, q.y + 0.4, q.z);
        ctx.events.onVoice("harp", 80, 0.55);
      }
    },
  };
}
