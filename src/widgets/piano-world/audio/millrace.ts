import * as Tone from "tone";
import { wheelCentre } from "../engine/citadel";
import { isAudioStarted } from "@/shared/lib/audio";

// A seamless wash with short bubbles. Reuse the already-unlocked world
// output, including its limiter and mute; stop on region unmount.
export function millrace() {
  const ctx = Tone.getContext();
  if (!isAudioStarted() || ctx.state !== "running") return null;
  const rate = 22050;
  const buffer = ctx.createBuffer(1, rate * 4, rate);
  const samples = buffer.getChannelData(0);
  let smooth = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    smooth += 0.19 * (Math.random() * 2 - 1 - smooth);
    const wave = 0.38 + 0.18 * Math.sin(4 * Math.PI * t) + 0.08 * Math.sin(Math.PI * t);
    samples[i] = wave * smooth;
  }
  for (let j = 0; j < 56; j++) {
    const start = Math.floor(Math.random() * samples.length);
    const freq = 320 + 840 * Math.random();
    for (let i = 0; i < rate * 0.08; i++) {
      const t = i / rate;
      samples[(start + i) % samples.length] +=
        0.075 * Math.exp(-75 * t) * Math.sin(2 * Math.PI * (freq + 1800 * t) * t);
    }
  }
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.loop = true;
  source.buffer = buffer;
  gain.gain.value = 0;
  source.connect(gain);
  Tone.connect(gain, Tone.getDestination());
  source.start();
  return {
    update(x: number, y: number, z: number) {
      const wheel = Math.max(0, 1 - Math.hypot(x - wheelCentre[0], y - wheelCentre[1], z - wheelCentre[2]) / 23);
      const well = Math.max(0, 1 - Math.hypot(x + 1, y - 12, z - 19) / 18);
      const gate = Math.max(0, 1 - Math.hypot(x + 8, y - 12, z - 31) / 10);
      const volume = Math.max(wheel, well * 0.68, gate * 0.39);
      gain.gain.setTargetAtTime(document.hidden ? 0 : volume * 0.32, ctx.currentTime, 0.18);
    },
    dispose() {
      source.stop();
      source.disconnect();
      gain.disconnect();
    },
  };
}
