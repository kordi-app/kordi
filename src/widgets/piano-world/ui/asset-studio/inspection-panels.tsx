"use client";

import { useTranslations } from "next-intl";
import { ACCESSORY_IDS, BODY_IDS, FACE_IDS, HAT_IDS, PET_IDS, TAILOR_STOCK } from "@/entities/character/catalog";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { MonoCard } from "@/shared/ui/mono-card";
import { RangeField } from "@/shared/ui/range-field";
import { SectionHeader } from "@/shared/ui/section-header";
import { LIGHTS } from "./asset-stage";
import type { StudioCopy } from "./copy";
import { optionalOptions, optionsFor, toggleVariant } from "./studio-ui";
import type { InspectionSession } from "./use-inspection-session";

const SLOTS = ["garment", "trinket"] as const;

export function EquipmentPanel({ copy, equipment }: { copy: StudioCopy; equipment: InspectionSession["equipment"] }) {
  const character = useTranslations("character");
  const tailor = useTranslations("tailor");
  const { appearance, tailoring, headwear, canIsolateCrown, crownOnly, chooseHeadwear, wear, fit, toggleCrownPreview } = equipment;
  return <MonoCard role="region" aria-label={copy.appearance} className="space-y-3 p-3.5">
    <SectionHeader size="sm">{copy.appearance}</SectionHeader>
    <div className="grid grid-cols-2 gap-2.5">
      <ChoiceField label={character("sections.body")} value={appearance.body} onChange={(id) => wear("body", id)}
        options={optionsFor(BODY_IDS, (item) => character(`body.${item}`))} />
      <ChoiceField label={character("sections.face")} value={appearance.face} onChange={(id) => wear("face", id)}
        options={optionsFor(FACE_IDS, (item) => character(`face.${item}`))} />
      <div className="col-span-full min-w-0 space-y-2">
        <ChoiceField label={copy.headwear} value={headwear ?? ""} onChange={chooseHeadwear} options={[
          { value: "", label: character("none") },
          { label: copy.hatsAndCrowns, options: optionsFor(HAT_IDS, (item) => character(`hat.${item}`)) },
          { label: copy.tailorHeadwear, options: optionsFor(TAILOR_STOCK.headwear, (item) => tailor(`items.${item}.name`)) },
        ]} />
        {canIsolateCrown && <Button variant={toggleVariant(crownOnly)} size="sm" className="pointer-coarse:min-h-11"
          aria-pressed={crownOnly} onClick={toggleCrownPreview}>{copy.crownOnly}</Button>}
      </div>
      <ChoiceField label={character("sections.pet")} value={appearance.pet ?? ""} onChange={(id) => wear("pet", id || null)}
        options={optionalOptions(character("none"), PET_IDS, (item) => character(`pet.${item}`))} />
      <ChoiceField label={character("sections.accessory")} value={appearance.accessory ?? ""} onChange={(id) => wear("accessory", id || null)}
        options={optionalOptions(character("none"), ACCESSORY_IDS, (item) => character(`accessory.${item}`))} />
      {SLOTS.map((slot) => <ChoiceField key={slot} label={slot === "garment" ? tailor("slots.garment") : copy.trinket}
        value={tailoring[slot] ?? ""} onChange={(id) => fit(slot, id || null)}
        options={optionalOptions(character("none"), TAILOR_STOCK[slot], (item) => tailor(`items.${item}.name`))} />)}
    </div>
  </MonoCard>;
}

export function CameraPanel({ copy, preview }: { copy: StudioCopy; preview: InspectionSession["preview"] }) {
  const { light, setLight, view, setView } = preview;
  return <MonoCard role="region" aria-label={copy.viewSettings} className="space-y-2 p-3.5">
    <SectionHeader size="sm">{copy.viewSettings}</SectionHeader>
    <div role="group" aria-label={copy.light} className="grid grid-cols-3 gap-1.5 pb-1">
      {LIGHTS.map((item) => <Button key={item} size="sm" variant={toggleVariant(light === item)} className="px-1.5 pointer-coarse:min-h-11"
        aria-pressed={light === item} onClick={() => setLight(item)}>{copy[item]}</Button>)}
    </div>
    <RangeField label={copy.yaw} value={view.yaw} min={-180} max={180} unit="°" onChange={(yaw) => setView((prev) => ({ ...prev, yaw }))} />
    <RangeField label={copy.pitch} value={view.pitch} min={-28} max={75} unit="°" onChange={(pitch) => setView((prev) => ({ ...prev, pitch }))} />
    <RangeField label={copy.zoom} value={view.zoom} min={55} max={190} unit="%" onChange={(zoom) => setView((prev) => ({ ...prev, zoom }))} />
  </MonoCard>;
}
