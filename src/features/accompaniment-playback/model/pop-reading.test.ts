import { describe, expect, it } from "vitest";
import { ACCOMPANIMENT_LESSONS, type AccompanimentResult } from "@kordi/practice/accompaniment";
import { readingFocus, readingLesson, readingStages, updateDeviceReading, type ReadingAttempt, type ReadingCommand } from "@kordi/practice/pop-reading";

const now = new Date(2026, 5, 1, 10);
const perfect: AccompanimentResult[] = Array(8).fill("onTime");
function write(records: ReadingAttempt[], stage: ReadingCommand["stage"], results: ReadingCommand["results"], time = now, id = "take") {
  return updateDeviceReading(records, { stage, results, attemptId: id, timeZone: "UTC" }, time);
}

describe("pop first takes", () => {
  it("matches tempo and all seven transitions while holding back distinct charts", () => {
    const charts = readingStages.map((stage) => readingLesson(stage).bars.map((bar) => bar[0].chord));
    const regular = ACCOMPANIMENT_LESSONS.filter((l) => l.style === "pop").map((l) => l.bars.map((b) => b[0].chord).join());
    const transitions = (chart: string[]) => chart.slice(1).map((to, i) => chart[i] + to).sort();
    expect(new Set(charts.map((c) => c.join())).size).toBe(3);
    for (const chart of charts) {
      expect(chart).toHaveLength(8);
      expect(regular).not.toContain(chart.join());
      expect(transitions(chart)).toEqual(transitions(charts[0]));
    }
  });

  it("preserves the first take, keeps interrupted bars distinct, and opens the next-day chart at midnight", () => {
    let rows = write([], "before", null);
    expect(() => write(rows, "before", null, now, "another")).toThrow();
    rows = write(rows, "before", []);
    expect(rows[0].results).toEqual([]);
    expect(() => write(rows, "before", perfect)).toThrow();
    expect(() => write(rows, "after", null)).toThrow();
    rows = write(rows, "practice", ["late", "onTime"]);
    rows = write(rows, "after", null);
    rows = write(rows, "after", perfect);
    expect(write(rows, "after", perfect)).toEqual(rows);
    expect(() => write(rows, "followup", null)).toThrow();
    expect(write(rows, "followup", null, new Date(2026, 5, 2)).at(-1)?.stage).toBe("followup");
  });

  it("prioritizes a transition missed in both charts", () => {
    const before = [...perfect]; before[2] = "late"; before[3] = "tryAgain";
    const after = [...perfect]; after[4] = "late";
    const item = (stage: ReadingAttempt["stage"], results: AccompanimentResult[]): ReadingAttempt =>
      ({ stage, results, startedAt: 0, reviewAt: 0, attemptId: "test" });
    expect(readingFocus([item("before", before), item("after", after)])).toMatchObject({ label: "G → Am", bar: 2 });
  });
});
