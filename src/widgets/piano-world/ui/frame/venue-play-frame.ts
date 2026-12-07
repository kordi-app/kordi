import {
  CATHEDRAL_BELLS, ECHO_ALCOVE, JAZZ_SPOTS, MURAL_PADS, NEON_TRACK_COLORS,
  neonCell, tapMural, updateChapelPlay, updateLoungePlay, updateNeonLoop,
} from "../../engine/venue-play";
import { playLoungeStep, setLoungeMix, setLoungeStyle } from "../../audio/lounge-band";
import type { FrameContext } from "./context";

export function stepNeonPlay({ s, now, fx, events }: FrameContext) {
  const grounded = !s.airborne && s.pos.y < 0.18;
  const tile = updateNeonLoop(s.pos, grounded);
  if (tile) {
    const at = neonCell(tile.track, tile.beat);
    fx?.ripple(at.x, 0.06, at.z, NEON_TRACK_COLORS[tile.track]);
    if (tile.on) events.onVoice("xylophone", [48, 60, 72][tile.track], 0.27);
  }
  const mural = tapMural(s.pos, grounded, now);
  if (mural < 0) return;
  const pad = MURAL_PADS[mural];
  events.onVoice("crystal", pad.note, 0.44);
  fx?.ripple(pad.x, 0.05, pad.z, pad.color);
}

export function stepChapelPlay({ s, now, fx, events }: FrameContext, midi: number | null) {
  const { bell, echo, notes } = updateChapelPlay(s.pos, !s.airborne, midi, now);
  if (bell >= 0) {
    const at = CATHEDRAL_BELLS[bell];
    events.onVoice("bell", at.note, 0.52);
    events.onVoice("harp", at.note + 12, 0.28, 0.22);
    fx?.ripple(at.x, 0.07, at.z, at.color);
  }
  if (echo) {
    const answer = notes?.length ? notes : [55, 62, 67];
    answer.forEach((note, i) => events.onVoice("pipe", Math.min(92, Math.max(48, note)), 0.38 - i * 0.025, i * 0.31));
    fx?.ripple(ECHO_ALCOVE.x, 0.08, ECHO_ALCOVE.z, "#d6c1f5");
  }
}

export function stepLoungePlay({ s, now, fx, events }: FrameContext) {
  const { mix, reply, record } = updateLoungePlay(s.pos, !s.airborne, now);
  if (mix) {
    setLoungeMix(mix);
    const spot = JAZZ_SPOTS.find(({ id }) => id === mix)!;
    fx?.ripple(spot.x, 0.06, spot.z, spot.color);
  }
  if (record) {
    setLoungeStyle(record.style);
    fx?.ripple(record.x, 0.05, record.z, record.color);
  }
  if (reply && !playLoungeStep(0.58)) {
    [60, 63, 67, 70].forEach((note, i) => events.onVoice("harp", note, 0.34, i * 0.15));
  }
}
