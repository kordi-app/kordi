import * as Tone from "tone";

const samples = new Map<string, Promise<AudioBuffer | undefined>>();

export function loadWorldSample(path: string) {
  const cached = samples.get(path);
  if (cached) return cached;
  const result = fetch(`/audio/${path}.wav`).then(async response => {
    if (!response.ok) throw new Error(response.statusText);
    return Tone.getContext().decodeAudioData(await response.arrayBuffer());
  }).catch(() => {
    samples.delete(path); // Allow a retry when the player revisits this area.
    return undefined;
  });
  samples.set(path, result);
  return result;
}
