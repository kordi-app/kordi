import * as Tone from "tone";
import type { Hunt } from "../engine/meadow-hunt";

// Each swish peaks just before its stage's contact frame.
const swings = ["swing", "upswing", "downswing", "chord"] as const;
const takes = [...swings, "cut", "finish", "bounce"] as const;
type Take = (typeof takes)[number];

export function createHuntAudio() {
  const context = Tone.getContext();
  const cache = new Map<Take, AudioBuffer>();
  const loading = new AbortController();
  for (const name of takes) {
    void fetch(`/audio/meadow/${name}.wav`, { signal: loading.signal })
      .then((response) => response.arrayBuffer())
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => cache.set(name, buffer))
      .catch(() => undefined); // Combat is playable even if a sample doesn't load.
  }
  const playing = new Set<AudioBufferSourceNode>();
  function play(name: Take, rate: number, volume: number, delay = 0) {
    const buffer = cache.get(name);
    if (!buffer || context.state !== "running" || Tone.getDestination().mute || document.hidden) return;
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain);
    Tone.connect(gain, Tone.getDestination());
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(context.currentTime + delay);
  }
  return {
    step(h: Hunt) {
      const stage = h.swing?.stage ?? 0;
      if (h.started && h.swing) play(swings[stage], h.swing.rate, [0.33, 0.33, 0.38, 0.39][stage]);
      if (h.connected) play(stage >= 2 ? "finish" : "cut", [1.02, 1.13, 0.91, 1.04][stage], stage >= 2 ? 0.32 : 0.26);
      if (h.hits.some((hit) => hit.source === "slime")) play("bounce", 0.86, 0.45);
      if (h.hits.some((hit) => hit.fatal && hit.source !== "slime")) play("bounce", 1.47, 0.4, 0.05);
    },
    dispose() {
      loading.abort();
      for (const sound of playing) sound.stop();
    },
  };
}
