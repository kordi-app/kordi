import * as Tone from "tone";
import type { Hunt } from "../engine/meadow-hunt";

// Each swish peaks just before its stage's contact frame.
const strokes = [
  { air: "swing", volume: .33, hit: "cut", pitch: 1.02, hitVolume: .26 },
  { air: "upswing", volume: .33, hit: "cut", pitch: 1.13, hitVolume: .26 },
  { air: "downswing", volume: .38, hit: "finish", pitch: .91, hitVolume: .32 },
  { air: "chord", volume: .39, hit: "finish", pitch: 1.04, hitVolume: .32 },
] as const;
const takes = [...strokes.map(stroke => stroke.air), "cut", "finish", "bounce", "bell-lamb"] as const;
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
      if (h.started && h.swing) {
        const { air, volume } = strokes[h.swing.stage];
        play(air, h.swing.rate, volume);
      }
      if (h.bell) play("bell-lamb", 1, h.bell);
      if (!h.hits.length) return;
      if (h.impact) {
        const { hit, pitch, hitVolume } = strokes[h.impact.stage];
        play(hit, pitch, hitVolume);
      }
      if (h.hits.some(hit => hit.source === "slime")) play("bounce", .86, .45);
      if (h.hits.some(hit => hit.source === "bell-lamb")) play("finish", .68, .23);
      if (h.hits.some(hit => hit.fatal && h.monsters[hit.target]?.species === "slime")) play("bounce", 1.47, .4, .05);
      if (h.hits.some(hit => hit.fatal && h.monsters[hit.target]?.species === "bell-lamb")) play("bell-lamb", 1.25, .28);
    },
    dispose() {
      loading.abort();
      for (const sound of playing) sound.stop();
    },
  };
}
