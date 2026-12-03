import { describe, expect, it } from "vitest";
import { ACCOMPANIMENT_LESSONS, matchesAccompaniment } from "@kordi/practice/accompaniment";

describe("accompaniment voicing targets", () => {
  it("accepts the demonstrated voicing for every bar", () => {
    for (const lesson of ACCOMPANIMENT_LESSONS) {
      for (const bar of lesson.bars) {
        expect(matchesAccompaniment(bar, bar.voicing)).toBe(true);
      }
    }
  });

  it("lets the jazz backing supply the root and still accepts the full chord", () => {
    const bar = ACCOMPANIMENT_LESSONS[1].bars[0];
    expect(matchesAccompaniment(bar, [65, 72])).toBe(true);
    expect(matchesAccompaniment(bar, [50, 53, 57, 60])).toBe(true);
    expect(matchesAccompaniment(bar, [53, 61])).toBe(false);
  });

  it("accepts the optional ninth in the R&B lesson", () => {
    const bar = ACCOMPANIMENT_LESSONS[2].bars[0];
    expect(matchesAccompaniment(bar, [...bar.voicing, 67])).toBe(true);
  });
});
