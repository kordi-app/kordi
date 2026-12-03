import { describe, expect, it } from "vitest";
import { jazzKeys, jazzLesson, jazzNote, jazzStages, jazzVerdict, parseJazzId } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson, matchesAccompaniment } from "@kordi/practice/accompaniment";
import { JAZZ_KEY_OFFSETS } from "@kordi/music/keyboard-map";

describe("major ii–V–I jazz course", () => {
  it("preserves note order and voice leading in all twelve keys", () => {
    for (const key of jazzKeys.keys()) {
      const a = jazzLesson("a", key);
      const b = jazzLesson("b", key);
      for (const lesson of [a, b]) {
        const [ii, v] = lesson.bars.map(bar => bar[0].voicing);
        expect(v.map((n, i) => n - ii[i]).sort()).toEqual([-1, 0, 0, 0]);
        for (const [i, [chord]] of lesson.bars.entries()) {
          const opposite = (lesson === a ? b : a).bars[i][0];
          for (const n of chord.voicing) {
            expect(jazzNote(key, n)).toBeTruthy();
            expect(Object.values(JAZZ_KEY_OFFSETS)).toContain(n - 48);
          }
          expect(jazzVerdict(chord, chord.voicing)).toBe("correct");
          expect(jazzVerdict(chord, [...chord.voicing].reverse().map(n => n + 12))).toBe("correct");
          expect(jazzVerdict(chord, [chord.bass, ...chord.voicing])).toBe("correct");
          expect(jazzVerdict(chord, opposite.voicing)).toBe("form");
          expect(matchesAccompaniment(jazzLesson("long", key).bars[i][0], opposite.voicing)).toBe(true);
        }
      }
      for (const stage of jazzStages) {
        const lesson = jazzLesson(stage, key);
        expect(findAccompanimentLesson(lesson.id)).toEqual(lesson);
        for (const bar of lesson.bars) for (const chord of bar)
          expect(matchesAccompaniment(chord, chord.voicing)).toBe(true);
      }
    }
  });

  it("distinguishes a missing tension, a wrong chord and the other valid form", () => {
    const ii = jazzLesson("a", 0).bars[0][0];
    expect(jazzVerdict(ii, [53, 60])).toBe("tension");
    expect(jazzVerdict(ii, [53, 57, 60, 63])).toBe("wrong");
    expect(jazzVerdict(ii, [60, 64, 65, 69])).toBe("form");
    expect(jazzVerdict(ii, [53])).toBe("partial");
    expect(matchesAccompaniment(findAccompanimentLesson("jazz")!.bars[0][0], [60, 64, 65, 69])).toBe(true);
  });

  it("provides a melody for the two song charts and rejects unknown record IDs", () => {
    for (const stage of ["long", "short"] as const) {
      const lesson = jazzLesson(stage, 1);
      expect(lesson.melody).toHaveLength(lesson.bars.length);
      expect(lesson.melody?.every(bar => bar.length === 8 && bar.some(Boolean))).toBe(true);
    }
    expect(jazzLesson("short", 2).bars[0].map(change => change.beat)).toEqual([0, 2]);
    expect(jazzNote(6, 59)).toBe("Cb");
    for (const id of ["ja12", "ja00", "jb-1", "jazz", "jshortb"]) expect(parseJazzId(id)).toBeUndefined();
  });
});
