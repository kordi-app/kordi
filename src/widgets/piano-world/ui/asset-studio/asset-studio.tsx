"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { buttonVariants } from "@/shared/ui/button-variants";
import { SectionHeader } from "@/shared/ui/section-header";
import { AssetLibrary, type FishPlateSource } from "./asset-library";
import { STUDIO_COPY } from "./copy";
import { InspectionWorkspace } from "./inspection-workspace";
import type { PropAiClient } from "./prop-ai-client";
import { PROP_AI_COPY } from "./prop-ai-copy";
import { PROP_COPY } from "./prop-copy";
import { StudioNavigation } from "./studio-navigation";
import { isCreationPage, type StudioCreationPage, type StudioPage } from "./studio-pages";
import { StudioWorkshop } from "./studio-workshop";
import { useInspectionSession } from "./use-inspection-session";

export function AssetStudio({ fishPlateSource, initialWorkshop = null, aiClient, sessionPreviewHref }: {
  fishPlateSource?: FishPlateSource;
  initialWorkshop?: StudioCreationPage | null;
  aiClient?: PropAiClient;
  sessionPreviewHref?: string;
} = {}) {
  const locale = useLocale() === "ko" ? "ko" : "en";
  const copy = STUDIO_COPY[locale];
  const [creation, setCreation] = useState(initialWorkshop);
  const inspection = useInspectionSession(copy, locale);
  const { library, inspectPage } = inspection;
  const page = creation ?? inspectPage;

  function choosePage(next: StudioPage) {
    if (next === page) return;
    if (isCreationPage(next)) {
      inspection.pause();
      setCreation(next);
    } else {
      setCreation(null);
      library.chooseCategory(next);
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[1600px] bg-background px-4 py-5 text-foreground sm:px-6 lg:py-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <SectionHeader as="h1" size="lg">{copy.title}</SectionHeader>
          <p className="mt-1 text-sm text-muted-foreground">{creation ? copy.workshopIntro : copy.intro}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a className={buttonVariants({ variant: "outline" })} href={locale === "ko" ? "?preview=library" : "?preview=library&lang=en"}>
            {locale === "ko" ? "에셋 라이브러리" : "Asset library"}
          </a>
          {sessionPreviewHref && <a className={buttonVariants({ variant: "outline" })} href={sessionPreviewHref} target="_blank" rel="noopener">
            {locale === "ko" ? "세션 미리보기 (새 탭)" : "Session preview (new tab)"}
          </a>}
        </div>
      </header>
      <div className={`grid items-start gap-4 ${creation || library.galleryOpen
        ? "lg:grid-cols-[12rem_minmax(0,1fr)]"
        : "lg:grid-cols-[12rem_minmax(0,1fr)_15rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[12rem_minmax(0,1fr)_17rem]"}`}>
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
          <StudioNavigation copy={copy} page={page} onChoose={choosePage} labels={{
            ai: PROP_AI_COPY[locale].tab, builder: PROP_COPY[locale].builder, preset: PROP_COPY[locale].preset,
            characters: copy.characters, creatures: copy.creatures, maps: copy.scenes, props: copy.props,
          }} />
          {!creation && <AssetLibrary copy={copy} item={library.item} gallery={library.galleryOpen} onPick={library.chooseItem}
            onGallery={library.toggleGallery} name={library.itemName} regionName={library.regionName} />}
        </div>
        {!creation && <InspectionWorkspace copy={copy} session={inspection} fishPlateSource={fishPlateSource} />}
        <StudioWorkshop localRender={Boolean(sessionPreviewHref)} copy={copy} page={creation} aiClient={aiClient} onPage={setCreation} />
      </div>
    </main>
  );
}
