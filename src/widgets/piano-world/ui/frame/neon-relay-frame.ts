import { RELAYS, relayStation, stepNeonRelay } from "../../engine/neon-relay";
import { groundAt } from "../../engine/physics";
import { TERRAINS } from "../../engine/terrains";
import type { FrameContext } from "./context";

const CALL_SIGN = [71, 74, 78, 83];

export function stepNeonRelayFrame({ s, now, region, events, fx }: FrameContext) {
  const ground = s.airborne ? null : groundAt(region, s.pos.x, s.pos.z, s.pos.y).solid;
  const station = ground === null ? null : relayStation(TERRAINS.neon.solids[ground]);
  const event = stepNeonRelay(station, now);
  if (!event || !station) return;
  const relay = RELAYS[station - 1];
  fx?.ripple(relay.pad.x, relay.roof.top + 0.08, relay.pad.z, relay.color);
  if (event.kind === "tuned") {
    events.onVoice("pipe", CALL_SIGN[station - 1], 0.48);
    events.onVoice("crystal", CALL_SIGN[station], 0.38, 0.14);
  } else {
    CALL_SIGN.forEach((note, i) => events.onVoice("crystal", note, 0.55, 0.14 * i));
    events.onVoice("bell", 47, 0.40, 0.42);
    fx?.confetti(relay.pad.x, relay.roof.top + 0.3, relay.pad.z);
  }
  events.onNeonRelay(event);
}
