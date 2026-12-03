"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { accompanimentTitle } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson } from "@kordi/practice/accompaniment";
import { accompanimentProgressQuery } from "@/entities/accompaniment";
import { ACCOMPANIMENT_LESSONS } from "@/features/accompaniment-playback";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";

export function AccompanimentProgressPanel({ userId }: { userId: number }) {
  const t = useTranslations("accompaniment");
  const format = useFormatter();
  const progress = useQuery(accompanimentProgressQuery(userId));

  const practicedJazz = [...new Set(progress.data?.map(record => record.lesson))]
    .flatMap(id => {
      const lesson = findAccompanimentLesson(id);
      return lesson?.jazz ? [lesson] : [];
    });

  return (
    <MonoCard className="space-y-4 px-5 py-5 sm:px-6">
      <SectionHeader as="h2" size="sm">{t("progress.title")}</SectionHeader>
      {progress.isPending ? (
        <p role="status" className="text-t3 text-muted-foreground">{t("progress.loading")}</p>
      ) : progress.isError && !progress.data ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-t3 text-destructive">{t("progress.loadFailed")}</p>
          <Button size="sm" variant="outline" onClick={() => void progress.refetch()}>{t("progress.retryLoad")}</Button>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {[...ACCOMPANIMENT_LESSONS, ...practicedJazz].map((lesson) => {
            const records = progress.data?.filter((record) => record.lesson === lesson.id) ?? [];
            const total = lesson.bars.length;
            const finished = records.some((record) => record.mode === "play" && record.bestMatched >= total);
            const guided = records.some((record) => record.mode === "guided" && record.bestMatched >= total);
            const status = finished ? "finished" : guided ? "guided" : records.length ? "practicing" : "notStarted";
            const best = Math.max(0, ...records.map((record) => record.bestOnTime));
            const last = records.map((record) => record.lastPracticedAt)
              .sort((a, b) => Date.parse(b) - Date.parse(a))[0];

            return (
              <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="space-y-1">
                  <h3 className="text-t4 font-semibold text-foreground">{accompanimentTitle(lesson.id, t)}</h3>
                  <p className="text-t3 text-muted-foreground">
                    {t(`progress.${status}`)}
                    {last ? ` · ${t("progress.bestOnTime", { best, total })}` : ""}
                  </p>
                  {last ? (
                    <p className="text-t2 text-muted-foreground">
                      {t("progress.lastPracticed", { date: format.dateTime(new Date(last), { dateStyle: "medium" }) })}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={{ pathname: ROUTES.ACCOMPANIMENT, query: { lesson: lesson.id } }}
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  {t(records.length ? "progress.continue" : "progress.start")}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </MonoCard>
  );
}
