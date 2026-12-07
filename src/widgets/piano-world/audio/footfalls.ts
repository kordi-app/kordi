import * as Tone from "tone";
import { REMOTE_FOOT_VOICES, type FootMaterial, type Footstep } from "../engine/footsteps";

/** Rounded shoe contact, followed by a surface-specific brush. */
const textures: Record<FootMaterial, { color: number; body: number; scuff: number; tail: number }> = {
  stone: { color: 0.14, body: 0.38, scuff: 0.22, tail: 0.032 },
  wood:  { color: 0.10, body: 0.56, scuff: 0.18, tail: 0.037 },
  metal: { color: 0.20, body: 0.34, scuff: 0.22, tail: 0.030 },
  grass: { color: 0.14, body: 0.22, scuff: 0.48, tail: 0.058 },
  sand:  { color: 0.20, body: 0.23, scuff: 0.43, tail: 0.053 },
  water: { color: 0.22, body: 0.27, scuff: 0.50, tail: 0.060 },
  cloth: { color: 0.09, body: 0.34, scuff: 0.19, tail: 0.040 },
  key:   { color: 0.12, body: 0.37, scuff: 0.16, tail: 0.028 },
};
const RATE = 22050;
const buffers = new Map<FootMaterial, AudioBuffer>();
const active = new Map<AudioBufferSourceNode, boolean>();

const PLAZA_TAKES = ["L1", "R1", "L2", "R2"];
let plazaBuffers: AudioBuffer[] = [];
let plazaLoad: Promise<void> | undefined;
let nextPlazaTake = 0;

/** Decode once through the same context used for playback. A missing take is nonfatal. */
export function preloadPlazaFootfalls() {
  return plazaLoad ??= Promise.all(PLAZA_TAKES.map(async (take) => {
    try {
      const reply = await fetch(`/audio/footsteps/stone-${take}.wav`);
      if (reply.ok) return await Tone.getContext().decodeAudioData(await reply.arrayBuffer());
    } catch {
      // Keep the other takes if one request fails or a browser can't decode it.
    }
  })).then((takes) => {
    plazaBuffers = takes.filter((take): take is AudioBuffer => take !== undefined);
  });
}

function sample(material: FootMaterial) {
  const cached = buffers.get(material);
  if (cached) return cached;
  const buffer = Tone.getContext().createBuffer(1, Math.ceil(RATE * 0.21), RATE);
  const pcm = buffer.getChannelData(0), profile = textures[material];
  let filtered = 0, body = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    const noise = Math.random() * 2 - 1;
    filtered += profile.color * (noise - filtered);
    body += 0.063 * (filtered - body);
    // Pad the attack instead of firing a broadband spike at contact.
    const press = Math.min(t / 0.015, 1);
    const contact = press * press * Math.exp(-t / 0.031);
    const scuffTime = Math.max(0, t - 0.012);
    const brush = (1 - Math.exp(-scuffTime / 0.018)) * Math.exp(-scuffTime / profile.tail);
    const splash = material === "water" ? 0.8 + 0.2 * Math.cos(190 * scuffTime) : 1;
    const fade = Math.min(1, (pcm.length - 1 - i) / (RATE * 0.025));
    pcm[i] = fade * (profile.body * contact * body
      + profile.scuff * brush * splash * (filtered - body));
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
  const recorded = hit.plaza && hit.local && !hit.landing;
  if (recorded && !plazaBuffers.length) {
    void preloadPlazaFootfalls();
    return;
  }
  const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
  source.buffer = recorded ? plazaBuffers[nextPlazaTake++ % plazaBuffers.length] : sample(hit.material);
  source.playbackRate.value = recorded ? 1 : (hit.landing ? 0.91 : 1.02) * (0.94 + Math.random() * 0.12);
  gain.gain.value = hit.volume * (recorded ? 0.55 : hit.landing ? 0.7 : 0.85);
  pan.pan.value = hit.pan;
  source.connect(gain); gain.connect(pan); Tone.connect(pan, Tone.getDestination());
  active.set(source, hit.local);
  source.onended = () => { source.disconnect(); gain.disconnect(); pan.disconnect(); active.delete(source); };
  source.start();
}

export function stopFootfalls() {
  for (const source of active.keys()) source.stop();
}
