import * as Tone from "tone";
import { REEL_TUGS, reelDrag, reelLoad } from "@/entities/character";

type Take = "reel" | "drag";
const samples = new Map<Take, Promise<AudioBuffer | undefined>>();

function load(take: Take) {
  const cached = samples.get(take);
  if (cached) return cached;
  const result = fetch(`/audio/fishing/${take}.wav`).then(async response => {
    if (!response.ok) throw new Error(response.statusText);
    return Tone.getContext().decodeAudioData(await response.arrayBuffer());
  }).catch(() => {
    samples.delete(take); // Retry on the next visit, never delay a catch.
    return undefined;
  });
  samples.set(take, result);
  return result;
}

/** One local fishing session. A late download must never play over the next cast. */
export function createFishingReel() {
  let reel: AudioBuffer | undefined, drag: AudioBuffer | undefined;
  void load("reel").then(buffer => { reel = buffer; });
  void load("drag").then(buffer => { drag = buffer; });
  const active = new Set<AudioBufferSourceNode>();

  function stop() {
    for (const source of active) source.stop();
    active.clear();
  }

  function play(grams: number) {
    const context = Tone.getContext(), output = Tone.getDestination();
    if (context.state !== "running" || output.mute || document.hidden) return;
    stop();
    const now = context.currentTime;
    const load = reelLoad(grams), slip = reelDrag(load);
    function sound(buffer: AudioBuffer, start: number, rate: number, envelope: [number, number][]) {
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const at = now + start;
      gain.gain.setValueAtTime(0, at);
      for (const [time, level] of envelope) gain.gain.linearRampToValueAtTime(level, at + time);
      source.connect(gain);
      Tone.connect(gain, output);
      active.add(source);
      source.onended = () => {
        active.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(at);
      source.stop(at + envelope[envelope.length - 1][0]);
    }

    // The fish takes line twice before the angler can wind it back in.
    if (drag && slip > 0) {
      const level = .27 * slip;
      sound(drag, 0, 1 - .18 * slip, [
        [REEL_TUGS[0], level * .8], [.2, level * .12], [REEL_TUGS[1], level], [.45, 0],
      ]);
    }
    if (reel) {
      const duration = .23 + .31 * Math.min(1, 1.6 * load);
      const level = .13 + .1 * load;
      sound(reel, .02 + .32 * slip, 1.18 - .33 * load, [
        [.025, level], [duration * .68, level * .77], [duration, 0],
      ]);
    }
  }

  return { play, stop };
}
