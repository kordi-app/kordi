import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { jazzVoicingLabels, type JazzVerdict } from "@kordi/practice/jazz-voicings";
import { practiceRange, type AccompanimentResult, type BarRange } from "@kordi/practice/accompaniment";
import type { AccompanimentLesson } from "@/features/accompaniment-playback";
import { displaySuffix } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import styles from "./accompaniment-screen.module.css";

export function SessionResult({ lesson, results, barDetails, voicingDetails, range, nextAction, onReplay, onChooseMode }: {
  lesson: AccompanimentLesson;
  results: readonly AccompanimentResult[];
  barDetails: readonly (readonly AccompanimentResult[])[];
  voicingDetails?: readonly (readonly (JazzVerdict | null)[])[];
  range: BarRange | null;
  nextAction?: ReactNode;
  onReplay: (range: BarRange | null) => void;
  onChooseMode: () => void;
}) {
  const t = useTranslations("accompaniment");
  const jazz = lesson.jazz;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const first = range?.first ?? 0;
  const total = results.length;
  const missed = results.indexOf("tryAgain");
  const weak = missed >= 0 ? missed : results.indexOf("late");
  const suggested = range ?? (weak >= 0 ? practiceRange(weak, lesson.bars.length) : null);
  const rangeLabel = (selection: BarRange) => t("chart.practiceRange", { first: selection.first + 1, last: selection.last + 1 });
  const onTime = results.filter((result) => result === "onTime").length;
  const matched = results.filter((result) => result !== "tryAgain").length;
  const formExercise = jazz && ["intro", "a", "b"].includes(jazz.stage);
  const otherFormBars = voicingDetails?.filter(measure => measure.includes("form")).length ?? 0;
  const matchedLabel = t(formExercise ? "jazzCourse.formMatched" : "sessionResult.matched", { matched, total });
  return (
    <section aria-label={t("sessionResult.title")} className="flex flex-col items-center gap-2 text-center">
      <h2 ref={title} tabIndex={-1} className="text-sm text-muted-foreground outline-none">{t("sessionResult.title")}
        {range && <> · {t("chart.range", { first: first + 1, last: range.last + 1 })}</>}
      </h2>
      <p className="flex flex-col items-center">
        <strong className="text-6xl font-semibold tracking-tight tabular-nums md:text-8xl">{onTime}/{total}</strong>
        <span className="text-sm text-muted-foreground">{t("sessionResult.onTime")}</span>
      </p>
      {formExercise ? <p role="status" className="text-sm text-muted-foreground">
        {matchedLabel}{otherFormBars > 0 ? " · " + t("jazzCourse.otherForms", { count: otherFormBars }) : ""}
      </p> : <p className="sr-only" role="status">{t("sessionResult.summary", { onTime, matched, total })}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {nextAction}
        {suggested && <Button onClick={() => onReplay(suggested)}>{rangeLabel(suggested)}</Button>}
        <Button variant={suggested || nextAction ? "outline" : "default"} onClick={() => onReplay(null)}>{t(range ? "chart.playFull" : "stage.replay")}</Button>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>{t("stage.breakdown")}</DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("stage.breakdown")}</DialogTitle>
            <DialogDescription>{matchedLabel}</DialogDescription>
            <ol className="max-h-[55svh] divide-y divide-border overflow-y-auto">
              {results.map((result, index) => {
                const bar = first + index;
                const selection = practiceRange(bar, lesson.bars.length);
                return (
                  <li key={bar} style={{ "--motion-step": index } as CSSProperties}
                    className={cn(styles.resultLine, "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm")}>
                    <span><span className="me-2 text-muted-foreground">{t("sessionResult.bar", { number: bar + 1 })}</span>
                      {lesson.bars[bar].map(({ chord }) => displaySuffix(chord)).join(" → ")}
                    </span>
                    <span>{t(`result.${result}`)}</span>
                    {jazz && lesson.bars[bar].map((change, i) => {
                      const verdict = voicingDetails?.[index]?.[i];
                      return verdict ? <p key={i} className="w-full text-start text-xs">{t("jazzCourse.feedback." + verdict,
                        jazzVoicingLabels(jazz.key, change))}</p> : null;
                    })}
                    {lesson.bars[bar].length > 1 && <dl className="order-last w-full text-xs text-muted-foreground">
                      {lesson.bars[bar].map((change, i) => (
                        <div key={change.beat} className="flex justify-between py-0.5">
                          <dt>{t("chart.atBeat", { n: change.beat + 1 })} · {displaySuffix(change.chord)}</dt>
                          <dd>{t(`result.${barDetails[index][i]}`)}</dd>
                        </div>
                      ))}
                    </dl>}
                    {result !== "onTime" && <Button size="sm" variant="outline" onClick={() => onReplay(selection)}>
                      {rangeLabel(selection)}
                    </Button>}
                  </li>
                );
              })}
            </ol>
          </DialogContent>
        </Dialog>
      </div>
      <Button variant="ghost" size="sm" onClick={onChooseMode}>{t("stage.changeMode")}</Button>
    </section>
  );
}
