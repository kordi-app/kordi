import { expect, it } from "vitest";
import { noteCountAt } from "./note-count";

it.each([1, 18, 10000, 1000000000])("counts a gain of %i in whole notes without overshooting", (gain) => {
  const start = 1000000000 - gain;
  const samples = Array.from({ length: 61 }, (_, frame) => noteCountAt(start, 1000000000, frame * 16));
  expect(samples[0]).toBe(start);
  expect(samples.at(-1)).toBe(1000000000);
  expect(samples.every((n, i) => Number.isInteger(n) && (i === 0 || n >= samples[i-1]))).toBe(true);
  if (gain > 1) expect(new Set(samples).size).toBeGreaterThan(2);
});

it("applies a death or purchase immediately", () => {
  expect(noteCountAt(10000, 0, 0)).toBe(0);
  expect(noteCountAt(50, 20, 0)).toBe(20);
});
