"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePianoInput } from "@/features/piano-player";
import { deviceRoadmapStore } from "@/features/accompaniment-playback";
import { accountRoadmapStore } from "@/features/chord-practice";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { buttonVariants } from "@/shared/ui/button-variants";
import { PopRoadmap } from "./pop-roadmap";
import { QuickPractice } from "./quick-practice";
import { ReviewEntryLink } from "./review-entry-link";

export function ChordPracticePage({ signedIn, quick, resume = false }: { signedIn: boolean; quick: boolean; resume?: boolean }) {
  if (quick) return <WebQuickPractice signedIn={signedIn} />;
  return <RoadmapPage key={String(signedIn) + resume} signedIn={signedIn} resume={resume} />;
}

function WebQuickPractice({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("popRoadmap");
  const piano = usePianoInput();
  return <QuickPractice piano={piano} navigation={<>
    <Link href={ROUTES.CHORD_PRACTICE} className={buttonVariants({ variant: "outline", size: "sm" })}>{t("back")}</Link>
    <ReviewEntryLink signedIn={signedIn} />
  </>} />;
}

function RoadmapPage({ signedIn, resume }: { signedIn: boolean; resume: boolean }) {
  const t = useTranslations("popRoadmap");
  const jazz = useTranslations("accompaniment.jazzCourse");
  const piano = usePianoInput();
  const cache = useQueryClient();
  const store = useMemo(() => {
    const source = signedIn ? accountRoadmapStore : deviceRoadmapStore;
    return {
      read: source.read,
      async complete(...args: Parameters<typeof source.complete>) {
        await source.complete(...args);
        await cache.invalidateQueries({ queryKey: signedIn ? ["accompaniment", "progress"] : ["pop-roadmap", "device"] });
      },
    };
  }, [cache, signedIn]);
  return <PopRoadmap store={store} piano={piano} resume={resume}
    quickAction={<Link href={{ pathname: ROUTES.CHORD_PRACTICE, query: { mode: "quick" } }} className={buttonVariants({ variant: "outline" })}>{t("quick")}</Link>}
    libraryAction={<><Link href={ROUTES.ACCOMPANIMENT} className={buttonVariants({ variant: "ghost", size: "sm" })}>{t("library")}</Link>
      <Link href={{ pathname: ROUTES.ACCOMPANIMENT, query: { lesson: "jintro0" } }} className={buttonVariants({ variant: "ghost", size: "sm" })}>{jazz("enter")}</Link></>}
    reviewAction={<ReviewEntryLink signedIn={signedIn} />} />;
}
