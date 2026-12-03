import { useTranslations } from "next-intl";
import { BEATS_PER_BAR, chordAtBeat, type AccompanimentLesson, type BarRange } from "@kordi/practice/accompaniment";
import { displaySuffix } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";

const beats = Array.from({ length: BEATS_PER_BAR }, (_, beat) => beat);

export function ChordChart({ lesson, bar, beat, range }: {
  lesson: AccompanimentLesson;
  bar: number;
  beat: number;
  range: BarRange | null;
}) {
  const t = useTranslations("accompaniment.chart");
  const splitBars = lesson.bars.some((measure) => measure.length > 1);
  return (
    <figure aria-label={t("title")} className="flex w-full max-w-4xl items-start gap-2 text-start sm:gap-4">
      <span className="mt-5 flex flex-col items-center font-serif text-lg leading-[0.8] font-bold sm:text-2xl">
        <span className="sr-only">{t("meter")}</span><span aria-hidden="true">4</span><span aria-hidden="true">4</span>
      </span>
      <ol className={cn("grid min-w-0 flex-1 gap-y-2 sm:gap-y-4", splitBars ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-4")}>
        {lesson.bars.map((measure, index) => {
          const playing = bar === index;
          const outside = range && (index < range.first || index > range.last);
          return (
            <li key={index} aria-current={playing ? "step" : undefined}
              className={cn("min-w-0 border-s border-control-border px-1.5 py-0.5 last:border-e-[3px] sm:px-3 sm:py-2",
                playing && "bg-accent ring-1 ring-inset ring-foreground", outside && "text-muted-foreground")}>
              <span className="block text-[10px] leading-3 tabular-nums text-muted-foreground">
                <span aria-hidden="true">{index + 1}</span><span className="sr-only">{t("measure", { n: index + 1 })}</span>
              </span>
              <div className="grid grid-cols-4">
                {measure.map((change, i) => (
                  <strong key={change.beat}
                    data-current-chord={playing && chordAtBeat(measure, beat) === change ? true : undefined}
                    style={{ gridColumn: `${change.beat + 1} / ${(measure[i + 1]?.beat ?? BEATS_PER_BAR) + 1}` }}
                    className="whitespace-nowrap text-base leading-6 font-semibold tracking-tight sm:text-2xl sm:leading-9">
                    <span className="sr-only">{t("atBeat", { n: change.beat + 1 })} </span>{displaySuffix(change.chord)}
                  </strong>
                ))}
              </div>
              <div aria-hidden="true" className="grid grid-cols-4">
                {beats.map((slot) => (
                  <span key={slot} data-current-beat={playing && slot === beat ? slot + 1 : undefined}
                    className={cn("flex h-5 items-center justify-center sm:h-7", playing && slot === beat && "rounded-sm bg-primary text-primary-foreground")}>
                    <span className="h-2.5 w-[3px] -skew-x-[22deg] bg-current sm:h-3.5 sm:w-1" />
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
