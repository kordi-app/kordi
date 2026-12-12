import { expect, it } from "vitest";
import { pianoNotes } from "./piano-spectrum";

function spectrum(rate: number, frequencies: number[], db = -30) {
  const binHz = rate / 8192;
  const bins = new Float32Array(4096).fill(-Infinity);
  for (const hz of frequencies) {
    const center = hz / binHz;
    for (let i = Math.round(center) - 1; i <= Math.round(center) + 1; i++) {
      bins[i] = db - 5 * (i - center) ** 2;
    }
  }
  return pianoNotes(bins, binHz);
}

it.each([44100, 48000])("keeps piano fundamentals at %i Hz", rate => {
  expect(spectrum(rate, [261.63, 329.63, 392, 523.3, 659.3, 785])).toEqual([60, 64, 67]);
  expect(spectrum(rate, [220, 261.63, 329.63, 392])).toEqual([57, 60, 64, 67]);
});

it("rejects silence, quiet peaks and the overtones of one note", () => {
  expect(spectrum(48000, [])).toEqual([]);
  expect(spectrum(48000, [220, 261.63, 329.63], -65)).toEqual([]);
  expect(spectrum(48000, [110, 220, 330, 440, 550, 660])).toEqual([]);
});
