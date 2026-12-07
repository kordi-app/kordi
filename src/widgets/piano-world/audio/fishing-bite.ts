import * as Tone from "tone";

/** A short water cue, routed through the same output and mute as the world. */
export function playFishingBite(gentle = false) {
  const context = Tone.getContext();
  const output = Tone.getDestination();
  if (context.state !== "running" || output.mute) return;

  const rate = 22050;
  const audio = context.createBuffer(1, Math.ceil(rate * (gentle ? 0.08 : 0.16)), rate);
  const pcm = audio.getChannelData(0);
  let smooth = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate;
    smooth += 0.22 * (Math.random() * 2 - 1 - smooth);
    const bubble = Math.sin(2 * Math.PI * ((gentle ? 530 : 280) * t + 1650 * t * t));
    pcm[i] = (gentle ? 0.08 : 0.24) * (1 - Math.exp(-350 * t)) * Math.exp(-32 * t) * (0.52 * bubble + smooth);
  }
  const source = context.createBufferSource();
  source.buffer = audio;
  Tone.connect(source, output);
  source.onended = () => source.disconnect();
  source.start();
}
