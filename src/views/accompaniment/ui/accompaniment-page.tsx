"use client";

import { useQuery } from "@tanstack/react-query";
import { completedJazzLessons } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson } from "@kordi/practice/accompaniment";
import { accompanimentProgressQuery, readDeviceJazzLessons } from "@/entities/accompaniment";
import { useState, useEffect, useEffectEvent } from "react";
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
  const [lesson, setLesson] = useState(() => findAccompanimentLesson(initialLesson) ?? ACCOMPANIMENT_LESSONS[0]);
  const piano = usePianoInput(!!lesson.jazz);
  const account = useQuery({ ...accompanimentProgressQuery(userId ?? 0), select: completedJazzLessons,
    enabled: userId !== undefined && lesson.style === "jazz" });
  const device = useQuery({ queryKey: ["jazz", "device"], queryFn: readDeviceJazzLessons,
    enabled: userId === undefined && lesson.style === "jazz" });
  const save = useSaveAccompanimentProgress(userId);
  const notifySaved = () => toast.success(t(userId === undefined ? "progress.savedOnDevice" : "progress.saved"), { id: "accompaniment-progress-saved" });
  const training = useAccompaniment(lesson, piano.activeNotes, (mode, results) => {
    if (userId === undefined && (!lesson.jazz || results.includes("tryAgain"))) return;
    save.mutate({ lesson: lesson.id, mode, results }, { onSuccess: notifySaved });
  });
  const restoreLesson = useEffectEvent(() => {
    const restored = findAccompanimentLesson(new URL(window.location.href).searchParams.get("lesson") ?? undefined) ?? ACCOMPANIMENT_LESSONS[0];
    if (restored.id !== lesson.id) {
      training.selectLesson();
      setLesson(restored);
    }
  });
  useEffect(() => {
    const restore = () => restoreLesson();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const showSave = !training.mode && training.results.length === lesson.bars.length &&
    save.variables?.lesson === lesson.id;
  return (
    <AccompanimentScreen
      lesson={lesson}
      learnedJazz={userId === undefined ? device.data : account.data}
      readingStore={userId === undefined ? undefined : accountReadingStore}
      readingKey={userId === undefined ? "device" : "user-" + userId}
      onSelectLesson={(item) => {
        training.selectLesson();
        setLesson(item);
        const url = new URL(window.location.href);
        url.searchParams.set("lesson", item.id);
        window.history.replaceState(null, "", url);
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
