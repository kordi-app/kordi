"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { accountReadingStore, useSaveAccompanimentProgress } from "@/features/chord-practice";
import { ACCOMPANIMENT_LESSONS, useAccompaniment } from "@/features/accompaniment-playback";
import { usePianoInput } from "@/features/piano-player";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";

import { AccompanimentScreen } from "./accompaniment-screen";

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
  const save = useSaveAccompanimentProgress(userId);
  const notifySaved = () => toast.success(t("progress.saved"), { id: "accompaniment-progress-saved" });
  const training = useAccompaniment(lesson, piano.activeNotes, (mode, results) => {
    if (userId === undefined) return;
    save.mutate({ lesson: lesson.id, mode, results }, { onSuccess: notifySaved });
  });
  const showSave = !training.mode && training.results.length === lesson.bars.length &&
    save.variables?.lesson === lesson.id;
  return (
    <AccompanimentScreen
      lesson={lesson}
      readingStore={userId === undefined ? undefined : accountReadingStore}
      readingKey={userId === undefined ? "device" : "user-" + userId}
      onSelectLesson={(item) => {
        training.selectLesson();
        setLesson(item);
      }}
      piano={piano}
      training={training}
      back={<Link href={ROUTES.CHORD_PRACTICE} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("back")}</Link>}
      saveStatus={<>
        {showSave && save.isPending ? <p role="status" className="text-t3 text-muted-foreground">{t("progress.saving")}</p> : null}
        {showSave && save.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2">
            <p className="text-t3 text-destructive">{t("progress.saveFailed")}</p>
            <Button size="sm" variant="outline" onClick={() => save.variables && save.mutate(save.variables, { onSuccess: notifySaved })}>
              {t("progress.retrySave")}
            </Button>
          </div>
        ) : null}
      </>}
    />
  );
}
