"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  ACCESSORY_IDS, DEFAULT_APPEARANCE, EMPTY_TAILOR_LOOK, HAT_IDS, TAILOR_STOCK, tryTailorItem,
} from "@/entities/character/catalog";
import { WardrobeModelUrls } from "@/entities/character/three";
import { Button } from "@/shared/ui/button";
import { ChevronLeft, ChevronRight, Maximize, Minimize, X } from "lucide-react";
import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";
import { Separator } from "@/shared/ui/separator";
import { REGION_IDS } from "../../engine/regions";
import { SPECIES } from "../../lib/fishing-catalog";
import { FishSpecimen } from "../neon-fishing/specimen-view";
import { WorldModelUrls } from "../world-model-url";
import type { Asset } from "./asset-stage";
import { modelUrl, needsReview, REVIEW_BYTES, REVIEW_TRIANGLES, type Catalog, type LibraryModel } from "./library-render";
import type { RenderBridge } from "./studio-render";
import { StudioModelPreview } from "./studio-session-preview";
import { PORTALS, PROPS, PROP_IDS } from "./world-library";
import styles from "./library-drawer.module.css";

type Locale = "ko" | "en";
type Scene = { key: string; label: string; asset: Asset };
export function gameScenes(regions: Catalog["regions"], locale: Locale): Scene[] {
  const region = (id: string) => regions[locale][id] ?? id;
  const scenes: Scene[] = [{ key: "moon-whale", label: locale === "ko" ? "어린 달고래" : "Moon whale calf", asset: { kind: "pet" } }];
  for (const id of PROP_IDS) scenes.push({ key: id, label: PROPS[id][locale === "ko" ? 0 : 1], asset: { kind: "prop", id } });
  for (const id of REGION_IDS) scenes.push({ key: id + "-map", label: region(id), asset: { kind: "region", id } });
  for (const { id, from, portal } of PORTALS) scenes.push({
    key: "portal-" + id, label: region(from) + " → " + region(portal.to), asset: { kind: "portal", id },
  });
  return scenes;
}

const worldViews: Record<string, Asset> = {
  "concert-garden": { kind: "region", id: "hall" }, encore: { kind: "region", id: "lagoon" },
  "piano-tabby": { kind: "prop", id: "cat" }, "travel-stones": { kind: "prop", id: "warp" },
  "world-waypoints": { kind: "prop", id: "Hall_Milepost" }, "hall-falls": { kind: "prop", id: "falls" },
  "hall-trees": { kind: "prop", id: "greenery" }, "neon-rooftop": { kind: "prop", id: "neonAlley" },
  "neon-street": { kind: "prop", id: "street" }, "neon-architecture": { kind: "prop", id: "city" },
  "neon-salon": { kind: "region", id: "salon" }, "music-neon": { kind: "prop", id: "neonSequencer" },
  "music-lounge": { kind: "prop", id: "lounge" }, "music-cathedral": { kind: "prop", id: "cathedral" },
};

export function gameView(model: LibraryModel): Asset | undefined {
  if (model.category === "world") return Object.hasOwn(worldViews, model.id) ? worldViews[model.id] : undefined;
  if (model.category === "fish") {
    const fish = SPECIES.find(id => id === model.id);
    return fish && { kind: "fish", id: fish };
  }
  const id = model.id === "crown-fire" ? "flame-crown" : model.id;
  const hat = HAT_IDS.find(item => item === id) ?? null;
  const accessory = ACCESSORY_IDS.find(item => item === id) ?? null;
  const item = Object.values(TAILOR_STOCK).flat().find(item => item === id);
  if (!hat && !accessory && !item && id !== "kordi") return;
  return { kind: "character", appearance: { ...DEFAULT_APPEARANCE, hat, accessory },
    tailoring: item ? tryTailorItem(EMPTY_TAILOR_LOOK, item) : EMPTY_TAILOR_LOOK };
}

export function LibraryPreview({ selection, locale, onClose, bridge, staticOnly, catalog, panelId, dock, activeCard, position, count, onMove }: {
  catalog: Catalog; selection: Scene | LibraryModel; locale: Locale; onClose: () => void; bridge?: RenderBridge; staticOnly: boolean;
  panelId: string; dock: RefObject<HTMLDivElement | null>; activeCard: RefObject<HTMLButtonElement | null>;
  position: number; count: number; onMove: (delta: number) => void;
}) {
  const [inGame, setInGame] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const mobile = useMediaQuery("(width < 56rem)");
  const modal = mobile || expanded;
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ko = locale === "ko";
  const model = "path" in selection ? selection : undefined;
  const asset = "asset" in selection ? selection.asset : gameView(selection);
  const label = "label" in selection ? selection.label : selection[locale];
  const id = "key" in selection ? selection.key : selection.id;
  const game = (!model || inGame) && asset;
  const urls = useMemo(() => new Map(catalog.entries.map(item => [item.path, modelUrl(item)])), [catalog]);
  const maximize = expanded ? (ko ? "전체화면 종료" : "Exit full screen") : (ko ? "전체화면" : "Full screen");
  const previous = ko ? "이전 에셋" : "Previous asset";
  const next = ko ? "다음 에셋" : "Next asset";

  useEffect(() => {
    body.current?.scrollTo(0, 0);
    if (!modal) {
      if (document.activeElement === document.body || document.activeElement === activeCard.current) {
        heading.current?.focus({ preventScroll: true });
      }
      activeCard.current?.scrollIntoView({ block: "nearest" });
    }
  }, [activeCard, id, modal]);

  return <Sheet open modal={modal} disablePointerDismissal={!modal} onOpenChange={(open, details) => {
    if (open) return;
    if (expanded && details.reason === "escape-key") {
      details.cancel();
      setExpanded(false);
    } else onClose();
  }}>
    <SheetContent id={panelId} side={mobile ? "bottom" : "right"} className={styles.drawer}
      portalContainer={dock} showOverlay={modal} showCloseButton={false} initialFocus={heading} finalFocus={false}
      data-expanded={expanded} aria-modal={modal}>
      <SheetHeader className="flex-row items-center gap-1 border-b border-border px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <SheetTitle ref={heading} tabIndex={-1} aria-live="polite" className="truncate outline-none" title={label}>{label}</SheetTitle>
          <SheetDescription className="truncate text-xs tabular-nums">
            {position >= 0 ? (position + 1) + " / " + count : ko ? "검색 결과 밖" : "Outside results"}
            <span className="ml-2 hidden lg:inline">{ko ? "← → 에셋 이동" : "← → Browse"}</span>
          </SheetDescription>
        </div>
        <Button variant="ghost" size="icon" disabled={position <= 0} title={previous} aria-label={previous}
          aria-keyshortcuts="ArrowLeft" onClick={() => onMove(-1)}><ChevronLeft aria-hidden /></Button>
        <Button variant="ghost" size="icon" disabled={position + 1 >= count} title={next} aria-label={next}
          aria-keyshortcuts="ArrowRight" onClick={() => onMove(1)}><ChevronRight aria-hidden /></Button>
        <Separator orientation="vertical" className="mx-1 my-2" />
        <Button variant="ghost" size="icon" title={maximize} aria-label={maximize} onClick={() => setExpanded(value => !value)}>
          {expanded ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
        </Button>
        <SheetClose render={<Button variant="ghost" size="icon" aria-label={ko ? "미리보기 닫기" : "Close preview"} />}>
          <X aria-hidden />
        </SheetClose>
      </SheetHeader>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
          {asset && model ? <>
            <Button size="sm" variant={!inGame ? "default" : "outline"} aria-pressed={!inGame}
              onClick={() => setInGame(false)}>{ko ? "원본 GLB" : "Original GLB"}</Button>
            <Button size="sm" variant={inGame ? "default" : "outline"} aria-pressed={inGame}
              onClick={() => setInGame(true)}>{ko ? "게임에서 보기" : "In game"}</Button>
          </> : <span className="text-sm text-muted-foreground">{model ? "GLB" : ko ? "게임 장면" : "Game scene"}</span>}
        </div>
        {game && game.kind === "fish" ?
          <NextIntlClientProvider locale={locale} timeZone="Asia/Seoul" messages={{ neonFishing: {
            [game.id]: label, specimen: ko ? "{fish} 입체 모형" : "{fish} model",
            turnLeft: ko ? "왼쪽으로 돌려보기" : "Turn left", turnRight: ko ? "오른쪽으로 돌려보기" : "Turn right",
          } }}>
            <div className="px-4 [--specimen-height:var(--stage-height)]"><FishSpecimen fish={game.id} modelUrl={model && modelUrl(model)} /></div>
          </NextIntlClientProvider> :
          <WorldModelUrls source={file => urls.get("models/" + file)}>
            <WardrobeModelUrls value={name => urls.get("wardrobe/" + name + ".glb")}>
              <StudioModelPreview inspector key={[id, model?.revision, game ? "game" : "glb"].join(":")} locale={locale} bridge={bridge} staticOnly={staticOnly}
                snapshot={{ label, file: id + ".glb", bytes: model?.bytes ?? 0, revision: model?.revision ?? id }}
                modelUrl={model ? modelUrl(model) : ""} gameAsset={game || undefined} />
            </WardrobeModelUrls>
          </WorldModelUrls>}
        {model && <div className="space-y-2 border-t border-border bg-sidebar px-4 py-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-all">{model.path}</span>
            <span className="tabular-nums">{(model.bytes / 1024).toFixed(1)} KiB</span>
          </div>
          {needsReview(model) && <p className="flex flex-wrap items-center gap-2">
            <strong className="rounded-control bg-foreground px-2 py-1 font-medium text-background">{ko ? "최적화 후보" : "Review"}</strong>
            {model.triangles >= REVIEW_TRIANGLES && <span>{ko ? "삼각형 25,000개 이상" : "At least 25,000 triangles"}</span>}
            {model.bytes >= REVIEW_BYTES && <span>{ko ? "용량 1 MiB 이상" : "At least 1 MiB"}</span>}
          </p>}
        </div>}
      </div>
    </SheetContent>
  </Sheet>;
}
