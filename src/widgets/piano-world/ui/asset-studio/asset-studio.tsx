"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ACCESSORY_IDS, BODY_IDS, DEFAULT_APPEARANCE, EMPTY_TAILOR_LOOK, FACE_IDS,
  HAT_IDS, PET_IDS, TAILOR_STOCK, equippedHeadwear, type Appearance, type TailorLook, type TailorSlot,
} from "@/entities/character/catalog";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { MonoCard } from "@/shared/ui/mono-card";
import { RangeField } from "@/shared/ui/range-field";
import { SectionHeader } from "@/shared/ui/section-header";
import type { CatPreviewMotion } from "../piano-cat-asset";
import { AssetLibrary, FishGallery, type FishPlateSource } from "./asset-library";
import { LampWorkshop } from "./lamp-workshop";
import { LAMP_PRESETS } from "./lamp-recipe";
import type { PropAiClient } from "./prop-ai-client";
import { PROP_AI_COPY } from "./prop-ai-copy";
import { PropAiWorkshop, type AiWorkspace } from "./prop-ai-workshop";
import { PropBuilder } from "./prop-builder";
import { PROP_COPY } from "./prop-copy";
import { changeProp, newPropHistory } from "./prop-recipe";
import { AssetStage, CROWNS, HOME_VIEW, LIGHTS, isWorldAsset, type Asset, type CrownId, type Light, type StageHandle } from "./asset-stage";
import { FRAME_COUNT, type Clip } from "./motion";
import { STUDIO_COPY } from "./copy";
import { ObjectInspector, SceneList } from "./object-editor";
import { StudioNavigation, isCreationPage, type StudioCreationPage, type StudioPage } from "./studio-navigation";
import { PORTALS, PROPS, libraryKey, modelGroup, type LibraryItem } from "./world-library";
import type { NodeRow, Selection, Transform, XYZ } from "./scene-editor";

const MODES = ["camera", "select", "move", "rotate", "scale"] as const;
type Mode = (typeof MODES)[number];
type Drag = { x: number; y: number; moved: boolean; picked: Selection | null; value: Transform | null };
const CLIPS = ["idle", "walk", "run", "jump"] as const;
const CAT_CLIPS = ["idle", "walk", "sit", "pet"] as const;
const SLOTS = ["garment", "trinket"] as const;
const isCrown = (item: string | null): item is CrownId => item !== null && Object.hasOwn(CROWNS, item);
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const wrapAngle = (n: number) => ((Math.round(n) + 180) % 360 + 360) % 360 - 180;

const toggleVariant = (selected: boolean) => selected ? "default" : "outline";
const optionsFor = <Value extends string,>(values: readonly Value[], labelFor: (value: Value) => string) =>
  values.map((value) => ({ value, label: labelFor(value) }));
const optionalOptions = <Value extends string,>(none: string, values: readonly Value[], labelFor: (value: Value) => string) =>
  [{ value: "" as const, label: none }, ...optionsFor(values, labelFor)];

export function AssetStudio({ fishPlateSource, catModelUrl, startWorkshop = false, startPreset = false, startBuilder = false, aiClient }: {
  fishPlateSource?: FishPlateSource;
  catModelUrl?: string;
  startWorkshop?: boolean;
  startPreset?: boolean;
  startBuilder?: boolean;
  aiClient?: PropAiClient;
} = {}) {
  const copy = STUDIO_COPY[useLocale() === "ko" ? "ko" : "en"];
  const character = useTranslations("character");
  const tailor = useTranslations("tailor");
  const fishing = useTranslations("neonFishing");
  const world = useTranslations("home.world.regions");
  const korean = useLocale() === "ko";
  const propCopy = PROP_COPY[korean ? "ko" : "en"];
  const aiCopy = PROP_AI_COPY[korean ? "ko" : "en"];
  const [creation, setCreation] = useState<StudioCreationPage | null>(
    startWorkshop ? (startPreset ? "preset" : startBuilder ? "builder" : "ai") : null,
  );
  const [aiWorkspace, setAiWorkspace] = useState<AiWorkspace>({ prompt: "" });
  const [lampRecipe, setLampRecipe] = useState(() => ({ ...LAMP_PRESETS.hall }));
  const [propHistory, setPropHistory] = useState(newPropHistory);
  const [item, setItem] = useState<LibraryItem>({ kind: "character" });
  const [galleryOpen, setGalleryOpen] = useState(false);
  const inspectPage = modelGroup(item) ?? "maps";
  const page = creation ?? inspectPage;
  const labels: Record<StudioPage, string> = {
    ai: aiCopy.tab, builder: propCopy.builder, preset: propCopy.preset,
    characters: copy.characters, creatures: copy.creatures, maps: copy.scenes, props: copy.props,
  };
  const kind = item.kind;
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
  const [tailoring, setTailoring] = useState(EMPTY_TAILOR_LOOK);
  const [crownOnly, setCrownOnly] = useState(false);
  const [view, setView] = useState(HOME_VIEW);
  const [light, setLight] = useState<Light>("studio");
  const [clip, setClip] = useState<Clip>("idle");
  const [playing, setPlaying] = useState(false);
  const [displayFrame, setDisplayFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState<Mode>("camera");
  const [active, setActive] = useState(false);
  const [catMotion, setCatMotion] = useState<CatPreviewMotion>("walk");
  const [nodes, setNodes] = useState<NodeRow[]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [transform, setTransform] = useState<Transform | null>(null);
  const stage = useRef<StageHandle>(null);
  const frame = useRef(0);
  const drag = useRef<Drag | null>(null);
  const previewHeading = useRef<HTMLDivElement>(null);
  const focusPreview = useRef(false);
  const builderTitle = useRef<HTMLHeadingElement>(null);
  const focusBuilder = useRef(false);

  useLayoutEffect(() => {
    if (creation !== "builder" || !focusBuilder.current) return;
    focusBuilder.current = false;
    builderTitle.current?.focus();
  }, [creation]);

  useLayoutEffect(() => {
    if (galleryOpen || !focusPreview.current) return;
    focusPreview.current = false;
    previewHeading.current?.focus();
  }, [galleryOpen]);

  const headwear = equippedHeadwear(appearance.hat, tailoring);
  const canIsolateCrown = isCrown(headwear);
  const isolatedCrown = kind === "character" && crownOnly && canIsolateCrown ? headwear : null;
  const previewClip = isolatedCrown ? "idle" : clip;
  const asset = useMemo<Asset>(() => {
    if (isolatedCrown) return { kind: "crown", id: isolatedCrown };
    return item.kind === "character" ? { kind: "character", appearance, tailoring } : item;
  }, [appearance, isolatedCrown, item, tailoring]);

  function itemName(entry: LibraryItem) {
    if (entry.kind === "character") return "Kordi";
    if (entry.kind === "pet") return character("pet.moon-whale");
    if (entry.kind === "fish") return fishing(entry.id);
    if (entry.kind === "region") return world(entry.id);
    if (entry.kind === "prop") return PROPS[entry.id][korean ? 0 : 1];
    const portal = PORTALS.find(({ id }) => id === entry.id);
    return portal ? `${world(portal.from)} → ${world(portal.portal.to)}` : copy.portal;
  }

  const name = isolatedCrown ? character(`hat.${isolatedCrown}`) : itemName(item);
  const id = "id" in asset ? asset.id : kind === "pet" ? "moon-whale" : [
    "kordi", appearance.body, appearance.face, tailoring.headwear ?? appearance.hat,
    tailoring.garment, tailoring.trinket ?? appearance.accessory, appearance.pet,
  ].filter(Boolean).join("-");
  const hasMotion = asset.kind === "character" || asset.kind === "pet" || asset.kind === "fish";
  const worldAsset = isWorldAsset(asset);
  const catPreview = asset.kind === "prop" && asset.id === "cat";
  const editTarget = selection && nodes.some((node) => node.id === selection.id) ? selection : null;

  function clearSelection() {
    setSelection(null);
    setTransform(null);
  }

  function chooseObject(next: Selection) {
    setSelection(next);
    setTransform(stage.current?.read(next) ?? null);
  }

  function editObject(target: Selection, next: Transform) {
    stage.current?.set(target, next);
    setTransform(next);
  }

  function seek(next: number) {
    setPlaying(false);
    frame.current = clamp(next, 0, FRAME_COUNT - 1);
    setDisplayFrame(frame.current);
    stage.current?.redraw();
  }

  function chooseItem(next: LibraryItem) {
    setGalleryOpen(false);
    if (libraryKey(item) === libraryKey(next)) return;
    setItem(next);
    setStatus("");
    setActive(false);
    setCatMotion("walk");
    setCrownOnly(false);
    clearSelection();
    setView(next.kind === "region" ? { ...HOME_VIEW, pitch: 34 } : HOME_VIEW);
    setClip(next.kind === "pet" || next.kind === "fish" ? "swim" : "idle");
    seek(0);
  }

  function choosePage(next: StudioPage) {
    if (next === page) return;
    if (isCreationPage(next)) {
      setPlaying(false);
      setCreation(next);
      return;
    }
    setCreation(null);
    if (next === inspectPage) return;
    chooseItem(next === "characters" ? { kind: "character" }
      : next === "creatures" ? { kind: "pet" }
      : next === "maps" ? { kind: "region", id: "hall" }
      : { kind: "prop", id: "tower" });
  }

  function toggleGallery() {
    if (galleryOpen) {
      focusPreview.current = true;
      setGalleryOpen(false);
      return;
    }
    setPlaying(false);
    clearSelection();
    setGalleryOpen(true);
  }

  function wear<Field extends keyof Appearance>(field: Field, value: Appearance[Field]) {
    setAppearance((prev) => ({ ...prev, [field]: value }));
  }

  function fit<Slot extends TailorSlot>(slot: Slot, value: TailorLook[Slot]) {
    setTailoring((prev) => ({ ...prev, [slot]: value }));
  }

  function chooseHeadwear(next: NonNullable<typeof headwear> | "") {
    wear("hat", HAT_IDS.find((item) => item === next) ?? null);
    fit("headwear", TAILOR_STOCK.headwear.find((item) => item === next) ?? null);
    if (crownOnly && next !== headwear) {
      clearSelection();
      setStatus("");
      if (!isCrown(next)) setCrownOnly(false);
    }
  }

  function toggleCrownPreview() {
    setCrownOnly(!crownOnly);
    setPlaying(false);
    setStatus("");
    clearSelection();
  }

  function savePng() {
    const handle = stage.current;
    if (!handle) return;
    const heldFrame = isolatedCrown ? 0 : Math.floor(frame.current);
    if (!isolatedCrown) seek(heldFrame);
    setStatus("");
    setSaving(true);
    handle.png((blob) => {
      setSaving(false);
      if (!blob) { setStatus(copy.saveError); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${id}-${light}-${previewClip}-${heldFrame}-yaw${view.yaw}-pitch${view.pitch}-zoom${view.zoom}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(copy.saved);
    });
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[1600px] bg-background px-4 py-5 text-foreground sm:px-6 lg:py-6">
      <header className="mb-4 border-b border-border pb-4">
        <SectionHeader as="h1" size="lg">{copy.title}</SectionHeader>
        <p className="mt-1 text-sm text-muted-foreground">{creation ? copy.workshopIntro : copy.intro}</p>
      </header>
      <div className={`grid items-start gap-4 ${creation || galleryOpen
        ? "lg:grid-cols-[12rem_minmax(0,1fr)]"
        : "lg:grid-cols-[12rem_minmax(0,1fr)_15rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[12rem_minmax(0,1fr)_17rem]"}`}>
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1">
          <StudioNavigation copy={copy} labels={labels} page={page} onChoose={choosePage} />
          {!creation && <AssetLibrary copy={copy} item={item} gallery={galleryOpen} onPick={chooseItem}
            onGallery={toggleGallery} name={itemName} regionName={world} />}
        </div>
        {creation ? <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          {creation === "ai"
            ? <PropAiWorkshop client={aiClient} workspace={aiWorkspace} setWorkspace={setAiWorkspace} onEdit={(recipe) => {
              setPropHistory((previous) => changeProp(previous, recipe));
              focusBuilder.current = true;
              setCreation("builder");
            }} />
            : creation === "builder" ? <PropBuilder history={propHistory} setHistory={setPropHistory} titleRef={builderTitle} />
            : <LampWorkshop recipe={lampRecipe} onRecipe={setLampRecipe} />}
        </div> : galleryOpen ? <FishGallery copy={copy} name={fishing} plateSource={fishPlateSource} onBack={toggleGallery} onPick={(id) => {
          focusPreview.current = true;
          chooseItem({ kind: "fish", id });
        }} /> : <>
        <MonoCard role="region" aria-label={copy.viewport} className="@container min-w-0 self-start overflow-hidden lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
            <div ref={previewHeading} tabIndex={-1} className="min-w-0">
              <p className="text-xs text-muted-foreground">{isolatedCrown ? copy.crownPreview : copy.viewport}</p>
              <SectionHeader size="md" className="truncate">{name}</SectionHeader>
            </div>
            <Button type="button" disabled={!ready || saving} onClick={savePng}>{copy.png}</Button>
          </div>
          <div className="border-t border-border bg-muted/30 px-3.5 py-2.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={copy.tools}>
              {MODES.map((item) => <Button key={item} variant={toggleVariant(mode === item)} size="sm" className="pointer-coarse:min-h-11"
                aria-pressed={mode === item} onClick={() => setMode(item)}>{copy[item]}</Button>)}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{mode === "camera" ? copy.drag : copy.editorHint}</p>
          </div>
          <div className={`relative h-[clamp(16rem,48dvh,39rem)] touch-none bg-[#303943] ${mode === "camera" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
            role="img" aria-label={`${copy.viewport} · ${name}`}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const picked = mode === "camera" || mode === "select" ? null : editTarget ?? stage.current?.pick(event.clientX, event.clientY) ?? null;
              if (picked && !editTarget) chooseObject(picked);
              drag.current = { x: event.clientX, y: event.clientY, moved: false, picked, value: picked ? (stage.current?.read(picked) ?? null) : null };
            }}
            onPointerMove={(event) => {
              const previous = drag.current;
              if (!previous || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const dx = event.clientX - previous.x;
              const dy = event.clientY - previous.y;
              if (!previous.moved && Math.hypot(dx, dy) < 4) return;
              previous.moved = true;
              if (mode === "camera") {
                previous.x = event.clientX;
                previous.y = event.clientY;
                setView((prev) => ({ ...prev, yaw: wrapAngle(prev.yaw - dx * 0.58), pitch: clamp(Math.round(prev.pitch + dy * 0.43), -28, 75) }));
              } else if (previous.picked && previous.value) {
                const start = previous.value;
                if (mode === "move") {
                  const ratio = kind === "region" ? 0.28 : 0.015;
                  editObject(previous.picked, { ...start, position: [start.position[0] + dx * ratio, start.position[1] - dy * ratio, start.position[2]] });
                } else if (mode === "rotate") {
                  editObject(previous.picked, { ...start, rotation: [start.rotation[0] + dy * 0.55, start.rotation[1] + dx * 0.55, start.rotation[2]] });
                } else if (mode === "scale") {
                  const factor = clamp(1 + (dx - dy) / 180, 0.02, 25);
                  editObject(previous.picked, { ...start, scale: start.scale.map((item) => item * factor) as XYZ });
                }
              }
            }}
            onPointerUp={(event) => {
              if (mode !== "camera" && !drag.current?.moved) {
                const picked = stage.current?.pick(event.clientX, event.clientY);
                if (picked) chooseObject(picked);
                else clearSelection();
              }
              drag.current = null;
            }}
            onLostPointerCapture={() => { drag.current = null; }}>
            <AssetStage asset={asset} view={view} light={light} clip={previewClip} playing={playing} active={active}
              catModelUrl={catModelUrl} catMotion={catMotion} selection={editTarget}
              frameRef={frame} handleRef={stage} onNodes={setNodes} onFrame={setDisplayFrame} onReady={setReady} unavailable={copy.unavailable} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3.5 py-2.5">
            <div role="group" aria-label={copy.angle} className="flex flex-wrap gap-1.5">
              {([["frontView", 0], ["sideView", 90], ["backView", 180]] as const).map(([key, yaw]) => {
                const pressed = Math.abs(view.yaw) === yaw && view.pitch === 8;
                return <Button key={key} size="sm" variant={toggleVariant(pressed)} className="pointer-coarse:min-h-11" aria-pressed={pressed}
                  onClick={() => setView((prev) => ({ ...prev, yaw, pitch: 8 }))}>{copy[key]}</Button>;
              })}
              <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={() => {
                stage.current?.focus(null);
                setView(kind === "region" ? { ...HOME_VIEW, pitch: 34 } : HOME_VIEW);
              }}>{copy.reset}</Button>
            </div>
            <span className="rounded-control bg-accent px-2 py-1 text-xs text-muted-foreground">{copy[light]}</span>
          </div>
          {catPreview ? <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5">
            <ChoiceField inline label={copy.motion} value={catMotion}
              options={optionsFor(CAT_CLIPS, (item) => item === "sit" ? copy.catSit : item === "pet" ? copy.catPet : copy[item])}
              onChange={(item) => { setCatMotion(item); setPlaying(true); }} />
            <Button variant="outline" size="sm" className="pointer-coarse:min-h-11"
              onClick={() => setPlaying(!playing)}>{playing ? copy.pause : copy.play}</Button>
          </div> : worldAsset && <div className="flex flex-wrap gap-2 border-t border-border px-3.5 py-2.5">
            <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => setPlaying(!playing)}>{playing ? copy.worldPause : copy.worldPlay}</Button>
            <Button variant={toggleVariant(active)} size="sm" className="pointer-coarse:min-h-11" aria-pressed={active} onClick={() => setActive(!active)}>{copy.active}</Button>
          </div>}
          {hasMotion && (
            <section aria-label={copy.timeline} className="grid items-end gap-3 border-t border-border p-3.5 @min-[28rem]:grid-cols-[minmax(7.5rem,1fr)_minmax(8rem,2fr)_auto]">
              <ChoiceField<Clip> label={copy.motion} value={clip} onChange={(next) => { setClip(next); seek(0); }}
                options={optionsFor(kind === "pet" || kind === "fish" ? ["idle", "swim"] : CLIPS, (item) => copy[item])} />
              <RangeField label={copy.frame} value={displayFrame + 1} min={1} max={FRAME_COUNT} disabled={clip === "idle"}
                valueText={`${displayFrame + 1} / ${FRAME_COUNT}`} onChange={(next) => seek(next - 1)} />
              <div className="flex flex-wrap gap-1.5">
                <Button variant="outline" className="h-11 px-2.5" disabled={clip === "idle" || displayFrame === 0}
                  aria-label={copy.previous} onClick={() => seek(displayFrame - 1)}>−1</Button>
                <Button variant="outline" className="h-11 min-w-16 px-2.5" disabled={clip === "idle"}
                  onClick={() => playing ? seek(Math.floor(frame.current)) : setPlaying(true)}>{playing ? copy.pause : copy.play}</Button>
                <Button variant="outline" className="h-11 px-2.5" disabled={clip === "idle" || displayFrame === FRAME_COUNT - 1}
                  aria-label={copy.next} onClick={() => seek(displayFrame + 1)}>+1</Button>
              </div>
            </section>
          )}
          <p role="status" className={status ? "px-3.5 pb-3 text-xs text-muted-foreground" : "sr-only"}>{status}</p>
        </MonoCard>

        <SceneList key={`${asset.kind}:${asset.kind === "character" ? "character" : id}`} copy={copy} nodes={nodes} selection={editTarget}
          onSelect={chooseObject} className="lg:col-start-1 lg:row-start-2" />

        <div className="min-w-0 space-y-4 lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <ObjectInspector copy={copy} node={editTarget ? nodes.find((node) => node.id === editTarget.id) : undefined}
            selection={editTarget} transform={transform} onSelect={chooseObject}
            onFocus={() => {
              if (!editTarget) return;
              stage.current?.focus(editTarget);
              setView({ ...HOME_VIEW, zoom: 100 });
            }}
            onReset={() => { if (editTarget) setTransform(stage.current?.reset(editTarget) ?? null); }}
            onChange={(field, index, value) => {
              if (!editTarget || !transform) return;
              const values: XYZ = [...transform[field]];
              values[index] = clamp(value, -10000, 10000);
              editObject(editTarget, { ...transform, [field]: values });
            }} />

          {kind === "character" && <MonoCard role="region" aria-label={copy.appearance} className="space-y-3 p-3.5">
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
          </MonoCard>}

          <MonoCard role="region" aria-label={copy.viewSettings} className="space-y-2 p-3.5">
            <SectionHeader size="sm">{copy.viewSettings}</SectionHeader>
            <div role="group" aria-label={copy.light} className="grid grid-cols-3 gap-1.5 pb-1">
              {LIGHTS.map((item) => <Button key={item} size="sm" variant={toggleVariant(light === item)} className="px-1.5 pointer-coarse:min-h-11"
                aria-pressed={light === item} onClick={() => setLight(item)}>{copy[item]}</Button>)}
            </div>
            <RangeField label={copy.yaw} value={view.yaw} min={-180} max={180} unit="°" onChange={(yaw) => setView((prev) => ({ ...prev, yaw }))} />
            <RangeField label={copy.pitch} value={view.pitch} min={-28} max={75} unit="°" onChange={(pitch) => setView((prev) => ({ ...prev, pitch }))} />
            <RangeField label={copy.zoom} value={view.zoom} min={55} max={190} unit="%" onChange={(zoom) => setView((prev) => ({ ...prev, zoom }))} />
          </MonoCard>
        </div>
        </>}
      </div>
    </main>
  );
}
