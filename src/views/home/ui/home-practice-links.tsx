"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowRight, Piano } from "lucide-react";
import { accompanimentTitle } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson } from "@kordi/practice/accompaniment";
import { accompanimentProgressQuery } from "@/entities/accompaniment";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { buttonVariants } from "@/shared/ui/button-variants";

export function HomePracticeLinks({ userId }: { userId?: number }) {
  const t = useTranslations();
  const lessons = useTranslations("accompaniment");
  const { data } = useQuery({
    ...accompanimentProgressQuery(userId ?? 0),
    enabled: userId !== undefined,
  });
  const latest = data?.toSorted((a, b) => Date.parse(b.lastPracticedAt) - Date.parse(a.lastPracticedAt))
    .find((row) => findAccompanimentLesson(row.lesson));

  return (
    <nav aria-label={t("home.shortcuts.label")} className="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-border px-3 py-1 md:px-5">
      <Link href={latest ? { pathname: ROUTES.ACCOMPANIMENT, query: { lesson: latest.lesson } } : ROUTES.ACCOMPANIMENT}
        className={buttonVariants({ size: "sm", variant: "secondary" })}>
        {latest ? t("home.shortcuts.resume", { lesson: accompanimentTitle(latest.lesson, lessons) }) : t("home.shortcuts.start")}
        <ArrowRight aria-hidden="true" />
      </Link>
      <Link href={ROUTES.PIANO} className={buttonVariants({ size: "sm", variant: "ghost" })}>
        <Piano aria-hidden="true" />{t("sidebar.nav.piano")}
      </Link>
    </nav>
  );
}
