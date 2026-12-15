import * as Tone from "tone";

/** A quiet ascending fifth, distinct from the water sounds at the float. */
export function playRareApproach() {
  const context = Tone.getContext();
  const output = Tone.getDestination();
  if (context.state !== "running" || output.mute) return;
  const rate = 22050;
  const audio = context.createBuffer(1, Math.round(rate * .46), rate);
  const pcm = audio.getChannelData(0);
  for (const [start, hz] of [[0, 659.25], [.115, 987.77]]) {
    for (let i = Math.ceil(start * rate); i < pcm.length; i++) {
      const t = i / rate - start;
      const envelope = (1 - Math.exp(-180 * t)) * Math.exp(-16 * t);
      pcm[i] += .09 * envelope * Math.sin(2 * Math.PI * hz * t);
    }
  }
  const source = context.createBufferSource();
  source.buffer = audio;
  Tone.connect(source, output);
  source.onended = () => source.disconnect();
  source.start();
}

/** A short water cue, routed through the same output and mute as the world. */
export function playFishingBite(gentle = false) {
  const context = Tone.getContext();
  const output = Tone.getDestination();
  if (context.state !== "running" || output.mute) return;

  const rate = 22050;
  const audio = context.createBuffer(1, Math.ceil(rate * (gentle ? 0.075 : 0.18)), rate);
  const pcm = audio.getChannelData(0);
  let smooth = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate;
    smooth += 0.22 * (Math.random() * 2 - 1 - smooth);
    const bubble = Math.sin(2 * Math.PI * ((gentle ? 530 : 182) * t + (gentle ? 1650 : -260) * t * t));
    const plunk = gentle ? 0 : Math.sin(2 * Math.PI * (102 * t - 105 * t * t)) * Math.exp(-29 * t) * .55;
    pcm[i] = (gentle ? 0.065 : 0.31) * (1 - Math.exp(-350 * t)) * Math.exp(-25 * t) * (0.52 * bubble + .70 * smooth + plunk);
  }
  const source = context.createBufferSource();
  source.buffer = audio;
  Tone.connect(source, output);
  source.onended = () => source.disconnect();
  source.start();
}
