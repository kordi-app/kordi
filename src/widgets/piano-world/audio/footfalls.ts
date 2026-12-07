import * as Tone from "tone";
import { REMOTE_FOOT_VOICES, type FootMaterial, type Footstep } from "../engine/footsteps";

/** Each surface shapes a short contact and a softer, continuous scuff. */
const textures: Record<FootMaterial, { color: number; body: number; scuff: number; tail: number }> = {
  stone: { color: 0.38, body: 0.30, scuff: 0.24, tail: 0.025 },
  wood:  { color: 0.23, body: 0.52, scuff: 0.20, tail: 0.028 },
  metal: { color: 0.58, body: 0.24, scuff: 0.20, tail: 0.023 },
  grass: { color: 0.26, body: 0.17, scuff: 0.58, tail: 0.047 },
  sand:  { color: 0.49, body: 0.13, scuff: 0.62, tail: 0.042 },
  water: { color: 0.47, body: 0.25, scuff: 0.64, tail: 0.050 },
  cloth: { color: 0.15, body: 0.27, scuff: 0.26, tail: 0.036 },
  key:   { color: 0.32, body: 0.37, scuff: 0.15, tail: 0.018 },
};
const RATE = 22050;
const buffers = new Map<FootMaterial, AudioBuffer>();
const active = new Map<AudioBufferSourceNode, boolean>();

function sample(material: FootMaterial) {
  const cached = buffers.get(material);
  if (cached) return cached;
  const buffer = Tone.getContext().createBuffer(1, Math.ceil(RATE * 0.21), RATE);
  const pcm = buffer.getChannelData(0), profile = textures[material];
  let filtered = 0, bass = 0, contact = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    const noise = Math.random() * 2 - 1;
    filtered += profile.color * (noise - filtered);
    bass += 0.037 * (filtered - bass);
    const texture = filtered - bass;
    contact += 0.12 * (texture - contact);
    const impact = (1 - Math.exp(-t * 620)) * Math.exp(-t / 0.013);
    const brush = (1 - Math.exp(-t * 65)) * Math.exp(-t / profile.tail);
    const splash = material === "water" ? 0.7 + 0.3 * Math.cos(290 * t) : 1;
    pcm[i] = impact * (0.58 * texture + profile.body * contact)
      + profile.scuff * brush * splash * texture;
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
