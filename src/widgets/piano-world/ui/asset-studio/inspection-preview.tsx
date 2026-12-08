"use client";

import { useRef, useSyncExternalStore } from "react";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { MonoCard } from "@/shared/ui/mono-card";
import { RangeField } from "@/shared/ui/range-field";
import { SectionHeader } from "@/shared/ui/section-header";
import { AssetStage, isWorldAsset } from "./asset-stage";
import type { StudioCopy } from "./copy";
import { dragTransform, INSPECTION_MODES, orbitView } from "./inspection-controls";
import { FRAME_COUNT, type Clip } from "./motion";
import type { Selection, Transform } from "./scene-editor";
import { optionsFor, toggleVariant } from "./studio-ui";
import type { InspectionSession } from "./use-inspection-session";

const CLIPS = ["idle", "walk", "run", "jump"] as const;
const SWIM_CLIPS = ["idle", "swim"] as const;
const CAT_CLIPS = ["idle", "walk", "sit", "pet"] as const;
const ANGLES = [["frontView", 0], ["sideView", 90], ["backView", 180]] as const;
type Drag = { x: number; y: number; moved: boolean; picked: Selection | null; value: Transform | null };

function InspectionTimeline({ copy, preview, swimming }: { copy: StudioCopy; preview: InspectionSession["preview"]; swimming: boolean }) {
  const { cursor, clip, chooseClip, playing, setPlaying, seek } = preview;
  const displayFrame = useSyncExternalStore(cursor.subscribe, cursor.snapshot, cursor.snapshot);
  return <section aria-label={copy.timeline} className="grid items-end gap-3 border-t border-border p-3.5 @min-[28rem]:grid-cols-[minmax(7.5rem,1fr)_minmax(8rem,2fr)_auto]">
    <ChoiceField<Clip> label={copy.motion} value={clip} onChange={chooseClip}
      options={optionsFor(swimming ? SWIM_CLIPS : CLIPS, (item) => copy[item])} />
    <RangeField label={copy.frame} value={displayFrame + 1} min={1} max={FRAME_COUNT} disabled={clip === "idle"}
      valueText={`${displayFrame + 1} / ${FRAME_COUNT}`} onChange={(next) => seek(next - 1)} />
    <div className="flex flex-wrap gap-1.5">
      <Button variant="outline" className="h-11 px-2.5" disabled={clip === "idle" || displayFrame === 0}
        aria-label={copy.previous} onClick={() => seek(displayFrame - 1)}>−1</Button>
      <Button variant="outline" className="h-11 min-w-16 px-2.5" disabled={clip === "idle"}
        onClick={() => playing ? seek(cursor.frame.current) : setPlaying(true)}>{playing ? copy.pause : copy.play}</Button>
      <Button variant="outline" className="h-11 px-2.5" disabled={clip === "idle" || displayFrame === FRAME_COUNT - 1}
        aria-label={copy.next} onClick={() => seek(displayFrame + 1)}>+1</Button>
    </div>
  </section>;
}

export function InspectionPreview({ copy, preview, selection }: {
  copy: StudioCopy;
  preview: InspectionSession["preview"];
  selection: InspectionSession["selection"];
}) {
  const {
    asset, name, isolatedCrown, stage, previewHeading, view, setView, resetView, light,
    cursor, previewClip, playing, setPlaying, ready, setReady, saving, savePng, status,
    mode, setMode, active, setActive, catMotion, setCatMotion, setNodes,
  } = preview;
  const { editTarget, chooseObject, clearSelection, editObject } = selection;
  const drag = useRef<Drag | null>(null);
  const swimming = asset.kind === "pet" || asset.kind === "fish";
  const catPreview = asset.kind === "prop" && asset.id === "cat";

  return <MonoCard role="region" aria-label={copy.viewport} className="@container min-w-0 self-start overflow-hidden lg:col-start-2 lg:row-span-2 lg:row-start-1">
    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
      <div ref={previewHeading} tabIndex={-1} className="min-w-0">
        <p className="text-xs text-muted-foreground">{isolatedCrown ? copy.crownPreview : copy.viewport}</p>
        <SectionHeader size="md" className="truncate">{name}</SectionHeader>
      </div>
      <Button type="button" disabled={!ready || saving} onClick={savePng}>{copy.png}</Button>
    </div>
    <div className="border-t border-border bg-muted/30 px-3.5 py-2.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={copy.tools}>
        {INSPECTION_MODES.map((item) => <Button key={item} variant={toggleVariant(mode === item)} size="sm" className="pointer-coarse:min-h-11"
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
          setView((view) => orbitView(view, dx, dy));
        } else if (mode !== "select" && previous.picked && previous.value) {
          editObject(previous.picked, dragTransform(previous.value, mode, dx, dy, asset.kind === "region"));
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
        catMotion={catMotion} selection={editTarget}
        frameRef={cursor.frame} handleRef={stage} onNodes={setNodes} onFrame={cursor.publish} onReady={setReady} unavailable={copy.unavailable} />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3.5 py-2.5">
      <div role="group" aria-label={copy.angle} className="flex flex-wrap gap-1.5">
        {ANGLES.map(([key, yaw]) => {
          const pressed = Math.abs(view.yaw) === yaw && view.pitch === 8;
          return <Button key={key} size="sm" variant={toggleVariant(pressed)} className="pointer-coarse:min-h-11" aria-pressed={pressed}
            onClick={() => setView((prev) => ({ ...prev, yaw, pitch: 8 }))}>{copy[key]}</Button>;
        })}
        <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={resetView}>{copy.reset}</Button>
      </div>
      <span className="rounded-control bg-accent px-2 py-1 text-xs text-muted-foreground">{copy[light]}</span>
    </div>
    {catPreview ? <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5">
      <ChoiceField inline label={copy.motion} value={catMotion}
        options={optionsFor(CAT_CLIPS, (item) => item === "sit" ? copy.catSit : item === "pet" ? copy.catPet : copy[item])}
        onChange={(item) => { setCatMotion(item); setPlaying(true); }} />
      <Button variant="outline" size="sm" className="pointer-coarse:min-h-11"
        onClick={() => setPlaying(!playing)}>{playing ? copy.pause : copy.play}</Button>
    </div> : isWorldAsset(asset) && <div className="flex flex-wrap gap-2 border-t border-border px-3.5 py-2.5">
      <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => setPlaying(!playing)}>
        {playing ? copy.worldPause : copy.worldPlay}
      </Button>
      <Button variant={toggleVariant(active)} size="sm" className="pointer-coarse:min-h-11"
        aria-pressed={active} onClick={() => setActive(!active)}>{copy.active}</Button>
    </div>}
    {(asset.kind === "character" || swimming) && <InspectionTimeline copy={copy} preview={preview} swimming={swimming} />}
    <p role="status" className={status ? "px-3.5 pb-3 text-xs text-muted-foreground" : "sr-only"}>{status}</p>
  </MonoCard>;
}
