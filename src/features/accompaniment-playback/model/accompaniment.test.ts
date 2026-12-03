import { describe, expect, it } from "vitest";
import { ACCOMPANIMENT_LESSONS, chordAtBeat, gradeBar, matchesAccompaniment, practiceRange } from "@kordi/practice/accompaniment";

describe("accompaniment voicing targets", () => {
  it("accepts the demonstrated voicing for every bar", () => {
    for (const lesson of ACCOMPANIMENT_LESSONS) {
      for (const bar of lesson.bars) {
        for (const chord of bar) expect(matchesAccompaniment(chord, chord.voicing)).toBe(true);
      }
    }
  });

  it("lets the jazz backing supply the root and still accepts the full chord", () => {
    const bar = ACCOMPANIMENT_LESSONS[1].bars[0][0];
    expect(matchesAccompaniment(bar, [65, 72])).toBe(true);
    expect(matchesAccompaniment(bar, [50, 53, 57, 60])).toBe(true);
    expect(matchesAccompaniment(bar, [53, 61])).toBe(false);
  });

  it("accepts the optional ninth in the R&B lesson", () => {
    const bar = ACCOMPANIMENT_LESSONS[2].bars[0][0];
    expect(matchesAccompaniment(bar, [...bar.voicing, 67])).toBe(true);
  });
});

describe("reading and grading the chart", () => {
  it("changes the jazz target on beat three and grades both chords", () => {
    const bar = ACCOMPANIMENT_LESSONS.find(({ id }) => id === "jazz2")!.bars[0];
    expect([0, 1, 2, 3].map((beat) => chordAtBeat(bar, beat).chord)).toEqual(["Dm7", "Dm7", "G7", "G7"]);
    expect(gradeBar(["onTime", "tryAgain"])).toBe("tryAgain");
    expect(gradeBar(["late", "onTime"])).toBe("late");
    expect(gradeBar(["onTime", "onTime"])).toBe("onTime");
  });

  it("includes the lead-in to a missed bar and keeps the original bar numbers", () => {
    expect(practiceRange(0, 4)).toEqual({ first: 0, last: 1 });
    expect(practiceRange(3, 4)).toEqual({ first: 2, last: 3 });
  });
});
