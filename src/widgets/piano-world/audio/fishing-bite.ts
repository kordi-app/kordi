import * as Tone from "tone";
import { loadWorldSample } from "./world-sample";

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

// A missed download must not cost the player their reaction window.
function splash(context: ReturnType<typeof Tone.getContext>) {
  const rate = 22050;
  const buffer = context.createBuffer(1, Math.round(rate * .15), rate);
  const samples = buffer.getChannelData(0);
  let water = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const last = water;
    water += .42 * (Math.random() * 2 - 1 - water);
    samples[i] = (water - last) * (1 - Math.exp(-180 * t)) * Math.exp(-32 * t);
  }
  return buffer;
}

export function createFishingBites() {
  let nibble: AudioBuffer | undefined, bite: AudioBuffer | undefined;
  void loadWorldSample("fishing/nibble").then(buffer => { nibble = buffer; });
  void loadWorldSample("fishing/bite").then(buffer => { bite = buffer; });
  let active: AudioBufferSourceNode | undefined;

  function stop() {
    active?.stop();
    active = undefined;
  }

  function play(gentle = false) {
    const context = Tone.getContext(), output = Tone.getDestination();
    if (context.state !== "running" || output.mute || document.hidden) return;
    const sample = gentle ? nibble : bite;
    if (!sample && gentle) return;
    stop();
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = sample ?? splash(context);
    gain.gain.value = gentle ? .083 : .207;
    source.connect(gain);
    Tone.connect(gain, output);
    source.onended = () => {
      if (active === source) active = undefined;
      source.disconnect();
      gain.disconnect();
    };
    active = source;
    source.start();
  }
  return { play, stop };
}
