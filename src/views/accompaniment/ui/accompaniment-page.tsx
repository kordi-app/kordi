"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { accompanimentProgressQuery, saveAccompanimentProgress, type AccompanimentProgressSubmission } from "@/entities/accompaniment";
import { ACCOMPANIMENT_LESSONS, useAccompaniment } from "@/features/chord-practice";
import { usePianoInput } from "@/features/piano-player";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";

import { AccompanimentScreen } from "./accompaniment-screen";

const BAR_RESULT = {
  onTime: "ON_TIME",
  late: "LATE",
  tryAgain: "MISSED",
} as const;

interface AccompanimentPageProps {
  userId?: number;
  initialLesson?: string;
}

export function AccompanimentPage({ userId, initialLesson }: AccompanimentPageProps) {
  const t = useTranslations("accompaniment");
  const piano = usePianoInput();
  const [lesson, setLesson] = useState(() =>
    ACCOMPANIMENT_LESSONS.find(({ id }) => id === initialLesson) ?? ACCOMPANIMENT_LESSONS[0],
  );
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: saveAccompanimentProgress,
    onSuccess: () => {
      if (userId !== undefined) {
        void queryClient.invalidateQueries({ queryKey: accompanimentProgressQuery(userId).queryKey });
      }
    },
  });
  const training = useAccompaniment(lesson, piano.activeNotes, (mode, results) => {
    if (userId === undefined) return;
    const submission: AccompanimentProgressSubmission = {
      lesson: lesson.id,
      mode,
      results: results.map((result) => BAR_RESULT[result]),
    };
    save.mutate(submission);
  });
  const showSave = !training.mode && training.results.length === lesson.bars.length &&
    save.variables?.lesson === lesson.id;
  return (
    <AccompanimentScreen
      lesson={lesson}
      onSelectLesson={(item) => {
        training.selectLesson();
        setLesson(item);
      }}
      piano={piano}
      training={training}
      back={<Link href={ROUTES.CHORD_PRACTICE} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("back")}</Link>}
      saveStatus={<>
        {showSave && save.isPending ? <p role="status" className="text-t3 text-muted-foreground">{t("progress.saving")}</p> : null}
        {showSave && save.isSuccess ? <p role="status" className="text-t3 text-muted-foreground">{t("progress.saved")}</p> : null}
        {showSave && save.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2">
            <p className="text-t3 text-destructive">{t("progress.saveFailed")}</p>
            <Button size="sm" variant="outline" onClick={() => save.variables && save.mutate(save.variables)}>
              {t("progress.retrySave")}
            </Button>
          </div>
        ) : null}
      </>}
    />
  );
}
