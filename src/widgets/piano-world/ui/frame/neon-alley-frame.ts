import { ALLEY_KEYS, ALLEY_ROOF, alleyRun, stepNeonAlley } from "../../engine/neon-alley";
import type { FrameContext } from "./context";

export function stepNeonAlleyFrame({ s, now, dt, fx, events }: FrameContext) {
  const { hit, roof } = stepNeonAlley(s.pos, !s.airborne, now, dt);
  if (hit >= 0) {
    const key = ALLEY_KEYS[hit];
    events.onVoice("xylophone", key.midi, 0.59);
    fx?.ripple(key.x, 0.065, key.z, key.color);
    if (alleyRun.openedAt === now) events.onVoice("crystal", 55, 0.27, 0.18);
  }
  if (roof) {
    [67, 70, 74, 77].forEach((note, i) => events.onVoice("harp", note, 0.46, i * 0.13));
    fx?.ripple(ALLEY_ROOF.x, ALLEY_ROOF.top + 0.04, ALLEY_ROOF.z, "#ffce85");
  }
}
