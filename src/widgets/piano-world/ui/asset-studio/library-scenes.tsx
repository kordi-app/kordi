"use client";

import { useMemo, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  ACCESSORY_IDS, DEFAULT_APPEARANCE, EMPTY_TAILOR_LOOK, HAT_IDS, TAILOR_STOCK, tryTailorItem,
} from "@/entities/character/catalog";
import { WardrobeModelUrls } from "@/entities/character/three";
import { WorldModelUrls } from "../world-model-url";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { REGION_IDS } from "../../engine/regions";
import { SPECIES } from "../../lib/fishing-catalog";
import { FishSpecimen } from "../neon-fishing/specimen-view";
import type { Asset } from "./asset-stage";
import { modelUrl, type Catalog, type LibraryModel } from "./library-render";
import type { RenderBridge } from "./studio-render";
import { StudioModelPreview } from "./studio-session-preview";
import { PORTALS, PROPS, PROP_IDS } from "./world-library";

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

export function LibraryPreview({ selection, locale, onClose, bridge, staticOnly, catalog }: {
  catalog: Catalog; selection: Scene | LibraryModel; locale: Locale; onClose: () => void; bridge?: RenderBridge; staticOnly: boolean;
}) {
  const [inGame, setInGame] = useState("asset" in selection);
  const ko = locale === "ko";
  const model = "path" in selection ? selection : undefined;
  const asset = "asset" in selection ? selection.asset : gameView(selection);
  const label = "label" in selection ? selection.label : selection[locale];
  const id = "key" in selection ? selection.key : selection.id;
  const game = inGame && asset;
  const urls = useMemo(() => new Map(catalog.entries.map(item => [item.path, modelUrl(item)])), [catalog]);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[94dvh] grid-cols-[minmax(0,1fr)] gap-3 overflow-y-auto sm:max-w-[min(72rem,94vw)]">
      <DialogTitle className="sr-only">{label}</DialogTitle>
      <div className="flex flex-wrap items-center gap-1.5 pr-9">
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
          <div className="[--specimen-height:50dvh]"><FishSpecimen fish={game.id} modelUrl={model && modelUrl(model)} /></div>
        </NextIntlClientProvider> :
        <WorldModelUrls source={file => urls.get("models/" + file)}>
          <WardrobeModelUrls value={name => urls.get("wardrobe/" + name + ".glb")}>
            <StudioModelPreview key={game ? "game" : "glb"} locale={locale} bridge={bridge} staticOnly={staticOnly}
              snapshot={{ label, file: id + ".glb", bytes: model?.bytes ?? 0, revision: model?.revision ?? id }}
              modelUrl={model ? modelUrl(model) : ""} gameAsset={game || undefined} />
          </WardrobeModelUrls>
        </WorldModelUrls>}
    </DialogContent>
  </Dialog>;
}
