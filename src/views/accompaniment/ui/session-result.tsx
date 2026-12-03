import type { CSSProperties } from "react";
import { useTranslations } from "next-intl";
import type { AccompanimentResult } from "@kordi/practice/accompaniment";
import type { AccompanimentLesson } from "@/features/accompaniment-playback";
import { displaySuffix } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import styles from "./accompaniment-screen.module.css";

export function SessionResult({ lesson, results, onReplay, onChooseMode }: {
  lesson: AccompanimentLesson;
  results: readonly AccompanimentResult[];
  onReplay: () => void;
  onChooseMode: () => void;
}) {
  const t = useTranslations("accompaniment");
  const total = lesson.bars.length;
  const onTime = results.filter((result) => result === "onTime").length;
  const matched = results.filter((result) => result !== "tryAgain").length;
  return (
    <section aria-label={t("sessionResult.title")} className="flex flex-col items-center gap-2 text-center">
      <h2 className="text-sm text-muted-foreground">{t("sessionResult.title")}</h2>
      <p className="flex flex-col items-center">
        <strong className="text-6xl font-semibold tracking-tight tabular-nums md:text-8xl">{onTime}/{total}</strong>
        <span className="text-sm text-muted-foreground">{t("sessionResult.onTime")}</span>
      </p>
      <p className="sr-only" role="status">{t("sessionResult.summary", { onTime, matched, total })}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={onReplay}>{t("stage.replay")}</Button>
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>{t("stage.breakdown")}</DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("stage.breakdown")}</DialogTitle>
            <DialogDescription>{t("sessionResult.matched", { matched, total })}</DialogDescription>
            <ol className="divide-y divide-border">
              {results.map((result, index) => (
                <li key={index} style={{ "--motion-step": index } as CSSProperties}
                  className={cn(styles.resultLine, "flex items-center justify-between gap-3 py-2 text-sm")}>
                  <span className="flex items-center gap-2 font-mono"><span className="text-muted-foreground">{t("sessionResult.bar", { number: index + 1 })}</span>{displaySuffix(lesson.bars[index].chord)}</span>
                  <span>{t(`result.${result}`)}</span>
                </li>
              ))}
            </ol>
          </DialogContent>
        </Dialog>
      </div>
      <Button variant="ghost" size="sm" onClick={onChooseMode}>{t("stage.changeMode")}</Button>
    </section>
  );
}
