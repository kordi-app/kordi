import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@/features/accompaniment-playback";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import styles from "./accompaniment-screen.module.css";

export function LessonPicker({ lesson, onSelect }: {
  lesson: AccompanimentLesson;
  onSelect: (lesson: AccompanimentLesson) => void;
}) {
  const t = useTranslations("accompaniment");
  const selectedId = lesson.jazz ? "jazz" : lesson.id;
  return (
    <>
      <select value={selectedId} aria-label={t("choose")}
        className="min-h-11 min-w-0 max-w-full rounded-control border border-control-border bg-background px-2 font-medium lg:hidden"
        onChange={(event) => {
          const selected = ACCOMPANIMENT_LESSONS.find(({ id }) => id === event.target.value);
          if (selected) onSelect(selected);
        }}>
        {ACCOMPANIMENT_LESSONS.map(({ id }) => <option key={id} value={id}>{t(`lessons.${id}.title`)}</option>)}
      </select>
      <div role="group" aria-label={t("choose")} className="relative isolate hidden auto-cols-fr grid-flow-col gap-2 lg:grid"
        style={{ "--lesson-index": ACCOMPANIMENT_LESSONS.findIndex(({ id }) => id === selectedId), "--lesson-count": ACCOMPANIMENT_LESSONS.length } as CSSProperties}>
        <span aria-hidden="true" className={cn(styles.indicator, styles.horizontal, "pointer-events-none absolute rounded-control bg-accent")} />
        {ACCOMPANIMENT_LESSONS.map((item) => (
          <Button key={item.id} variant="outline" aria-pressed={selectedId === item.id}
            className="relative h-auto min-h-10 bg-transparent hover:bg-transparent aria-pressed:border-primary aria-pressed:font-semibold"
            onClick={() => { if (selectedId !== item.id) onSelect(item); }}>
            {t(`lessons.${item.id}.title`)}
          </Button>
        ))}
      </div>
    </>
  );
}
