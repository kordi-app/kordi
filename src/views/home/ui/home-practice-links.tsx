"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowRight, Piano } from "lucide-react";
import { accompanimentTitle } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson } from "@kordi/practice/accompaniment";
import { completedPopSteps, nextPopStep, popSteps } from "@kordi/practice/pop-roadmap";
import { deviceRoadmapStore } from "@/features/accompaniment-playback";
import { accompanimentProgressQuery } from "@/entities/accompaniment";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { buttonVariants } from "@/shared/ui/button-variants";

export function HomePracticeLinks({ userId }: { userId?: number }) {
  const t = useTranslations();
  const lessons = useTranslations("accompaniment");
  const course = useTranslations("popRoadmap");
  const { data } = useQuery({
    ...accompanimentProgressQuery(userId ?? 0),
    enabled: userId !== undefined,
  });
  const device = useQuery({ queryKey: ["pop-roadmap", "device"], queryFn: deviceRoadmapStore.read,
    enabled: userId === undefined, staleTime: 0 });
  const done = userId === undefined ? device.data : data && completedPopSteps(data);
  const next = done && nextPopStep(done);
  const latest = data?.toSorted((a, b) => Date.parse(b.lastPracticedAt) - Date.parse(a.lastPracticedAt))
    .find(row => popSteps.some(step => step === row.lesson) || findAccompanimentLesson(row.lesson));
  const library = latest && findAccompanimentLesson(latest.lesson);
  function practiceShortcut() {
    if (library) return {
      href: { pathname: ROUTES.ACCOMPANIMENT, query: { lesson: library.id } },
      label: t("home.shortcuts.resume", { lesson: accompanimentTitle(library.id, lessons) }),
    };
    if (!done?.length) return null;
    if (!next) return { href: ROUTES.ACCOMPANIMENT, label: course("library") };
    return {
      href: { pathname: ROUTES.CHORD_PRACTICE, query: { resume: "1" } },
      label: t("home.shortcuts.resume", { lesson: course(next + ".title") }),
    };
  }
  const shortcut = practiceShortcut();

  return (
    <nav data-world-shortcuts aria-label={t("home.shortcuts.label")} className="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-border px-3 py-1 md:px-5">
      {shortcut ? (
        <Link href={shortcut.href} className={buttonVariants({ size: "sm", variant: "secondary" })}>
          {shortcut.label}
          <ArrowRight aria-hidden="true" />
        </Link>
      ) : null}
      <Link href={ROUTES.PIANO} className={buttonVariants({ size: "sm", variant: "ghost" })}>
        <Piano aria-hidden="true" />{t("sidebar.nav.piano")}
      </Link>
    </nav>
  );
}
