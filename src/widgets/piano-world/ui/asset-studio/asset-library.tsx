"use client";

import { useLayoutEffect, useRef } from "react";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { REGION_IDS, type RegionId } from "../../engine/regions";
import { FISH_BY_SITE, SPECIES, type Fish } from "../../lib/neon-fishing";
import { FishPlate } from "../neon-fishing/specimen-view";
import type { StudioCopy } from "./copy";
import {
  characterModels, creatureModels, libraryKey, modelGroup, modelGroups, worldFolderFor, worldFolders, worldModels,
  type LibraryItem, type ModelGroup,
} from "./world-library";

export type FishPlateSource = (fish: Fish) => string | undefined;

export function AssetLibrary({ copy, item, gallery, onPick, onGallery, name, regionName }: {
  copy: StudioCopy;
  item: LibraryItem;
  gallery: boolean;
  onPick: (item: LibraryItem) => void;
  onGallery: () => void;
  name: (item: LibraryItem) => string;
  regionName: (id: RegionId) => string;
}) {
  const group = modelGroup(item);
  const folder = worldFolderFor(item);
  const { props, portals } = worldModels(folder);
  const option = (entry: LibraryItem) => ({ value: libraryKey(entry), label: name(entry) });
  const creatures = item.kind === "fish" ? [item, ...creatureModels] : creatureModels;
  const candidates = group === "characters" ? characterModels : group === "creatures" ? creatures : [...props, ...portals];

  function chooseGroup(next: ModelGroup) {
    if (next === group) return;
    onPick(next === "characters" ? { kind: "character" } : next === "creatures" ? { kind: "pet" } : { kind: "prop", id: "tower" });
  }

  return <MonoCard role="region" aria-label={copy.asset} className="min-w-0 self-start space-y-3 p-3.5 lg:col-start-1 lg:row-start-1">
    <SectionHeader size="sm">{copy.asset}</SectionHeader>
    <div role="group" aria-label={copy.scope} className="grid grid-cols-2 gap-1.5">
      <Button size="sm" className="min-h-9 px-1.5 pointer-coarse:min-h-11" variant={group ? "default" : "outline"} aria-pressed={group !== null}
        onClick={() => { if (!group) onPick({ kind: "character" }); }}>{copy.models}</Button>
      <Button size="sm" className="min-h-9 px-1.5 pointer-coarse:min-h-11" variant={group ? "outline" : "default"} aria-pressed={group === null}
        onClick={() => { if (group) onPick({ kind: "region", id: "hall" }); }}>{copy.scenes}</Button>
    </div>
    {item.kind === "region" ? <ChoiceField label={copy.map} value={item.id}
      onChange={(id) => onPick({ kind: "region", id })} options={REGION_IDS.map((id) => ({ value: id, label: regionName(id) }))} /> : <>
      <div role="group" aria-label={copy.category} className="grid grid-cols-3 gap-1 lg:grid-cols-1">
        {modelGroups.map((entry) => <Button key={entry} size="sm" variant={group === entry ? "secondary" : "ghost"}
          className="h-auto min-h-8 px-1.5 py-1 text-center whitespace-normal lg:justify-start lg:px-3 lg:text-start pointer-coarse:min-h-11"
          aria-pressed={group === entry} onClick={() => chooseGroup(entry)}>{copy[entry]}</Button>)}
      </div>
      {group === "props" && <ChoiceField label={copy.worldFolder} value={folder} options={worldFolders.map((id) => ({
        value: id, label: id === "common" ? copy.common : regionName(id),
      }))} onChange={(next) => {
        const models = worldModels(next);
        const first = next === "hall" ? { kind: "prop", id: "tower" } as const : models.props[0] ?? models.portals[0];
        if (first) onPick(first);
      }} />}
      {!gallery && <ChoiceField label={copy.model} value={libraryKey(item)} options={group === "props" ? [
        ...(props.length ? [{ label: copy.prop, options: props.map(option) }] : []),
        ...(portals.length ? [{ label: copy.portal, options: portals.map(option) }] : []),
      ] : candidates.map(option)} onChange={(key) => {
        const selected = candidates.find((entry) => libraryKey(entry) === key);
        if (selected) onPick(selected);
      }} />}
      {group === "creatures" && <Button size="sm" variant={gallery ? "secondary" : "outline"} className="w-full justify-between gap-1 px-2 pointer-coarse:min-h-11"
        aria-pressed={gallery} onClick={onGallery}>{copy.fishGuide}<span className="text-xs text-muted-foreground">{copy.fishSpecies.replace("{count}", String(SPECIES.length))}</span></Button>}
    </>}
  </MonoCard>;
}

export function FishGallery({ copy, name, plateSource, onPick, onBack }: {
  copy: StudioCopy;
  name: (fish: Fish) => string;
  plateSource?: FishPlateSource;
  onPick: (fish: Fish) => void;
  onBack: () => void;
}) {
  const title = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { title.current?.focus(); }, []);

  return <MonoCard role="region" aria-label={copy.fishGuide} className="min-w-0 self-start space-y-5 p-3.5 sm:p-5 lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div ref={title} tabIndex={-1}>
        <SectionHeader size="md">{copy.fishGuide} · {copy.fishSpecies.replace("{count}", String(SPECIES.length))}</SectionHeader>
        <p className="mt-1 text-sm text-muted-foreground">{copy.fishGuideHint}</p>
      </div>
      <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={onBack}>{copy.viewport}</Button>
    </div>
    {(["north", "front"] as const).map((site) => <section key={site} aria-label={copy[site]} className="space-y-2.5">
      <SectionHeader as="h3" size="sm">{copy[site]}</SectionHeader>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-10">
        {FISH_BY_SITE[site].map((fish) => <li key={fish} className="min-w-0">
          <Button variant="outline" className="h-auto w-full min-w-0 flex-col gap-2 px-1.5 py-2 text-xs whitespace-normal"
            onClick={() => onPick(fish)}>
            <FishPlate fish={fish} src={plateSource?.(fish)} className="block aspect-[5/3] w-full rounded-control bg-muted" />
            <span className="text-balance">{name(fish)}</span>
          </Button>
        </li>)}
      </ul>
    </section>)}
  </MonoCard>;
}
