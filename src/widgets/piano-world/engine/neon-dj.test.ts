import { describe, expect, it } from "vitest";
import { DJ_CUES, DJ_DURATION, DJ_PERFECT, DJ_WINDOW, judgeDjHit } from "./neon-dj";

describe("midnight DJ timing", () => {
  it("leaves space for the count-in and has time to catch the final cue", () => {
    expect(judgeDjHit(0, new Set())).toBeNull();
    expect(DJ_CUES).toHaveLength(24);
    expect(DJ_CUES.at(-1)! + DJ_WINDOW).toBeLessThan(DJ_DURATION);
  });

  it("distinguishes centered, forgiving and missed taps", () => {
    const first = DJ_CUES[0];
    expect(judgeDjHit(first - DJ_PERFECT, new Set())).toEqual({ index: 0, perfect: true });
    expect(judgeDjHit(first - DJ_WINDOW, new Set())).toEqual({ index: 0, perfect: false });
    expect(judgeDjHit(first - DJ_WINDOW - 1, new Set())).toBeNull();
  });

  it("scores only once per cue and still accepts later beats after a miss", () => {
    const shortGap = DJ_CUES.findIndex((time, index) => DJ_CUES[index + 1] - time === 250);
    const elapsed = DJ_CUES[shortGap] + 100;
    expect(judgeDjHit(elapsed, new Set())?.index).toBe(shortGap);
    expect(judgeDjHit(elapsed, new Set([shortGap]))?.index).toBe(shortGap + 1);
    expect(judgeDjHit(DJ_CUES.at(-1)!, new Set())?.index).toBe(DJ_CUES.length - 1);
  });
});
