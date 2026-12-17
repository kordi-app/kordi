import type { PlayerSim } from "./player";
import { WORLD_CONTRACT } from "./world-contract";

export const LIFT = { ...WORLD_CONTRACT.lift, radius: 1.68, wait: 0.42, padRadius: 0.83, press: 0.11 };

export interface LiftTrip {
  startedAt: number;
  toTop: boolean;
  /** A second floor call waits for arrival and boarding at the first stop. */
  nextAt?: number;
}

export interface LiftChannel {
  trip: LiftTrip;
  request: (startedAt: number, callTop?: boolean) => void;
}

export type LiftEvent = "unlock" | "start" | "arrive" | "call";

/** Each region owns its own clock, passengers and pressure switches. */
export function createLift(
  LIFT: typeof WORLD_CONTRACT.lift & { radius: number; wait: number; padRadius: number; press: number },
  timetable?: (ms: number) => LiftTrip,
) {
  const parked: LiftTrip = { startedAt: 0, toTop: true };
  const stop = (top: boolean) => (top ? LIFT.high : LIFT.low);

  function currentLeg(trip: LiftTrip, ms: number): LiftTrip {
    return trip.nextAt && ms >= trip.nextAt ? { startedAt: trip.nextAt, toTop: !trip.toTop } : trip;
  }

  function height(trip: LiftTrip, ms: number) {
    const elapsed = ms - trip.startedAt;
    if (!trip.startedAt || elapsed >= LIFT.durationMs) return stop(trip.toTop);
    const travel = ((LIFT.high - LIFT.low) * Math.max(0, elapsed)) / LIFT.durationMs;
    return trip.toTop ? LIFT.low + travel : LIFT.high - travel;
  }

  // Only the channel timetable and clock drive the platform. No player or jump state.
  const fallsLift = {
    channel: null as LiftChannel | null,
    trip: parked,
    ms: 0,
    y: LIFT.high,
    previousY: LIFT.high,
    direction: 0,
    departed: false,
    arrived: false,
    carry: false,
  };

  const initialPads = {
    upper: 0,
    lower: 0,
    deckOpacity: 1,
    hold: 0,
    armed: true,
    unlocked: false,
    pulse: -Infinity,
    contact: null as boolean | null,
    pressedFor: 0,
    sent: false,
  };
  const liftPads = { ...initialPads };

  function enterFallsTrail(unlocked: boolean, saved: LiftTrip = parked, ms = 0) {
    const trip = timetable?.(ms) ?? currentLeg(saved, ms);
    const y = height(trip, ms);
    Object.assign(fallsLift, {
      channel: null,
      trip,
      ms,
      y,
      previousY: y,
      direction: Math.sign(stop(trip.toTop) - y),
      departed: false,
      arrived: false,
      carry: false,
    });
    Object.assign(liftPads, initialPads, { unlocked: unlocked || !!trip.startedAt });
  }

  function advanceFallsLift(channel: LiftChannel | null, ms: number) {
    const car = fallsLift;
    const joining = !!channel && channel !== car.channel;
    car.channel = channel;
    car.ms = joining ? ms : Math.max(ms, car.ms);
    const schedule = timetable?.(car.ms) ?? channel?.trip ?? car.trip;
    const trip = currentLeg(schedule, car.ms);
    const changed = trip.startedAt !== car.trip.startedAt || trip.toTop !== car.trip.toTop;
    const moving = car.direction !== 0;
    car.previousY = car.y;
    car.trip = trip;
    car.y = height(trip, car.ms);
    car.direction = Math.sign(stop(trip.toTop) - car.y);
    car.departed = changed && !joining && !!car.direction && car.previousY === stop(!trip.toTop);
    car.arrived = moving && !changed && !car.direction;
    car.carry = car.departed || (moving && !changed);
  }

  type Position = { x: number; y: number; z: number };
  const overDeck = (pos: Position) => (pos.x - LIFT.x) ** 2 + (pos.z - LIFT.z) ** 2 <= LIFT.radius ** 2;

  // Only feet on the deck count as passengers for switches and presence.
  function rideFallsLift(pos: Position, grounded: boolean) {
    const car = fallsLift;
    if (
      !car.carry ||
      !grounded ||
      // The lower switch rises to meet the car. A waiting player is still
      // below the previous deck, even inside the usual boarding tolerance.
      (car.previousY > car.y && pos.y < car.previousY - 0.01) ||
      Math.abs(pos.y - car.previousY) > 0.12 ||
      !overDeck(pos)
    )
      return false;
    pos.y = car.y;
    liftPads.armed = false;
    return true;
  }

  /** Before walking, move the jump's reference floor by the actual deck travel.
   * The lift uses world time, while jump physics caps each step at 50 ms. */
  function moveLiftRider(s: Pick<PlayerSim, "pos" | "airborne" | "jumped" | "restY">) {
    const car = fallsLift;
    if (s.airborne) {
      // restY was set to the exact deck height at takeoff. Once the rider
      // leaves the disk or the trip changes, stop following the platform.
      if (s.jumped && car.carry && s.restY === car.previousY && overDeck(s.pos)) {
        s.pos.y += car.y - car.previousY;
        s.restY = car.y;
      }
      return false;
    }
    const carried = rideFallsLift(s.pos, true);
    if (carried) s.restY = car.y;
    return carried;
  }

  function request(callTop?: boolean) {
    const { channel, trip, ms } = fallsLift;
    if (channel) {
      channel.request(trip.startedAt, callTop);
      return;
    }
    // Solo mode follows the same two-stop timetable as WorldLobby.requestLift.
    const ready = trip.startedAt + LIFT.durationMs + LIFT.dwellMs;
    if (callTop !== undefined && trip.startedAt && ms < ready) {
      fallsLift.trip = { ...trip, nextAt: ready };
    } else {
      fallsLift.trip = { startedAt: ms, toTop: !trip.toTop };
      fallsLift.direction = trip.toTop ? -1 : 1;
    }
  }

  function stepLiftPads(
    pos: Position,
    grounded: boolean,
    dt: number,
    now: number,
    carried: boolean,
  ): LiftEvent | null {
    const car = fallsLift,
      pads = liftPads;
    const dx = pos.x - LIFT.x;
    const d2 = dx ** 2 + (pos.z - LIFT.z) ** 2;
    const high =
      grounded &&
      Math.abs(pos.y - LIFT.high) < 0.23 &&
      dx ** 2 + (pos.z - LIFT.upperPadZ) ** 2 <= LIFT.padRadius ** 2;
    const low = grounded && Math.abs(pos.y - LIFT.low) < 0.18 && d2 <= LIFT.reach ** 2;
    const contact = high ? true : low ? false : null;
    if (contact !== pads.contact) {
      pads.contact = contact;
      pads.pressedFor = 0;
      pads.sent = false;
    }
    const upperPending = car.trip.toTop ? car.direction > 0 : !!car.trip.nextAt;
    const lowerPending = car.trip.toTop ? !!car.trip.nextAt : car.direction < 0;
    const ease = 1 - Math.exp(-dt * 24);
    pads.upper += (Number(high || upperPending) - pads.upper) * ease;
    // Release the switch over the last part of the descent, before swapping
    // the floor under the caller's feet for the parked deck.
    const press = lowerPending || low ? Math.min(1, (car.y - LIFT.low) / 1.6) : 0;
    pads.lower += (press - pads.lower) * ease;
    // The lower button is directly inside the shaft. Clear the descending
    // disk above a waiting avatar (including hats) without moving any rider.
    const gap = car.y - pos.y;
    if (car.direction < 0 && gap > 0 && !carried && d2 < (LIFT.radius + 1.8) ** 2) {
      const side = Math.sqrt(d2) - LIFT.radius;
      const t = Math.min(1, Math.max(0, side - 0.8, (gap - 3.4) / 1.4));
      pads.deckOpacity = t * t * (3 - 2 * t);
    } else {
      pads.deckOpacity = 1;
    }
    if (d2 > (LIFT.radius + 0.25) ** 2) pads.armed = true;
    if (car.trip.startedAt) pads.unlocked = true;
    if (!pads.unlocked && grounded && d2 < 4.7 ** 2 && Math.abs(pos.y - LIFT.high) < 0.26) {
      pads.unlocked = true;
      pads.pulse = now;
      return "unlock";
    }
    if (carried && (car.arrived || car.departed)) {
      pads.pulse = now;
      return car.arrived ? "arrive" : "start";
    }
    // One request per foot contact. Wait for the position report before asking
    // the server, and never call the car back just by riding it out of a stop.
    if (contact !== null && !pads.sent) {
      pads.pressedFor += dt;
      if (contact === car.trip.toTop || carried || car.trip.nextAt) pads.sent = true;
      else if (pads.pressedFor >= 0.13) {
        pads.sent = true;
        pads.armed = false;
        pads.pulse = now;
        request(contact);
        return "call";
      }
    }
    const aboard = grounded && d2 <= LIFT.reach ** 2 && Math.abs(pos.y - car.y) < 0.12;
    if (!pads.armed || !aboard || car.direction || car.trip.nextAt) {
      pads.hold = 0;
      return null;
    }
    pads.hold += dt;
    if (pads.hold < LIFT.wait) return null;
    pads.hold = 0;
    pads.armed = false;
    request();
    if (car.channel) return null;
    pads.pulse = now;
    return "start";
  }

  return { fallsLift, liftPads, enterFallsTrail, advanceFallsLift, rideFallsLift, moveLiftRider, stepLiftPads };
}

export const { fallsLift, liftPads, enterFallsTrail, advanceFallsLift, rideFallsLift, moveLiftRider, stepLiftPads } =
  createLift(LIFT);
