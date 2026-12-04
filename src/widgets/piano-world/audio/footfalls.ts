import * as Tone from "tone";
import { REMOTE_FOOT_VOICES, type FootMaterial, type Footstep } from "../engine/footsteps";

/** Heel impact and a softer, delayed toe contact: resonances and grit follow what the foot hit. */
const textures: Record<FootMaterial, { pitch: number; ring: number; grit: number; bright: number; toe: number }> = {
  stone: { pitch: 190, ring: 0.43, grit: 0.66, bright: 0.49, toe: 0.045 },
  wood:  { pitch: 128, ring: 0.71, grit: 0.34, bright: 0.29, toe: 0.055 },
  metal: { pitch: 440, ring: 0.59, grit: 0.49, bright: 0.73, toe: 0.036 },
  grass: { pitch: 82,  ring: 0.18, grit: 1.15, bright: 0.32, toe: 0.058 },
  sand:  { pitch: 69,  ring: 0.13, grit: 1.05, bright: 0.68, toe: 0.069 },
  water: { pitch: 270, ring: 0.34, grit: 1.08, bright: 0.47, toe: 0.074 },
  cloth: { pitch: 73,  ring: 0.25, grit: 0.64, bright: 0.12, toe: 0.052 },
  key:   { pitch: 220, ring: 0.32, grit: 0.36, bright: 0.31, toe: 0.038 },
};
const RATE = 22050;
const buffers = new Map<FootMaterial, AudioBuffer>();
const active = new Map<AudioBufferSourceNode, boolean>();

function sample(material: FootMaterial) {
  const cached = buffers.get(material);
  if (cached) return cached;
  const buffer = Tone.getContext().createBuffer(1, Math.ceil(RATE * 0.21), RATE);
  const pcm = buffer.getChannelData(0), profile = textures[material];
  let low = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    const noise = Math.random() * 2 - 1;
    low += profile.bright * (noise - low);
    const toe = Math.max(0, t - profile.toe);
    const envelope = (1 - Math.exp(-t * 900)) * Math.exp(-t * 43)
      + 0.42 * (1 - Math.exp(-toe * 800)) * Math.exp(-toe * 34);
    const phase = 2 * Math.PI * profile.pitch * t;
    const body = Math.sin(phase + (material === "water" ? 3 * Math.sin(38 * t) : 0))
      + 0.29 * Math.sin(phase * (material === "metal" ? 2.76 : 1.61));
    pcm[i] = envelope * (profile.grit * low + profile.ring * body + 0.22 * Math.sin(2 * Math.PI * 62 * t));
  }
  buffers.set(material, buffer);
  return buffer;
}

/** Uses the already unlocked shared music context and its master output/limiter. No per-avatar audio node. */
export function playFootfall(hit: Footstep) {
  const ctx = Tone.getContext();
  if (ctx.state !== "running" || Tone.getDestination().mute) return;
  let count = 0;
  for (const local of active.values()) if (local === hit.local) count++;
  if (count >= (hit.local ? 1 : REMOTE_FOOT_VOICES)) return;
  const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
  source.buffer = sample(hit.material);
  source.playbackRate.value = (hit.landing ? 0.91 : 1.02) * (0.94 + Math.random() * 0.12);
  gain.gain.value = hit.volume;
  pan.pan.value = hit.pan;
  source.connect(gain); gain.connect(pan); Tone.connect(pan, Tone.getDestination());
  active.set(source, hit.local);
  source.onended = () => { source.disconnect(); gain.disconnect(); pan.disconnect(); active.delete(source); };
  source.start();
}

export function stopFootfalls() {
  for (const source of active.keys()) source.stop();
}
