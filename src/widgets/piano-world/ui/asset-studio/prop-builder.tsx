"use client";

import { useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction, type Ref } from "react";
import { useLocale } from "next-intl";
import { Button } from "@/shared/ui/button";
import { ChoiceField } from "@/shared/ui/choice-field";
import { Input } from "@/shared/ui/input";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { STUDIO_COPY } from "./copy";
import { disposeGeneratedModel, encodeModel } from "./model-export";
import { PROP_COPY } from "./prop-copy";
import { buildPropObject } from "./prop-model";
import {
  MAX_FILE_BYTES, PROP_FINISHES, PROP_LIMIT, PROP_SHAPES, PROP_TRANSFORM_LIMITS,
  addPropPart, canGroupProp, changeProp, deletePropNodes, findProp, flattenProp, groupPropNodes, newPropRecipe,
  normalizePropAxis, parsePropRecipe, redoProp, replacePropNode, safePropFilename, undoProp,
  type PropHistory, type PropNode, type PropRecipe, type PropShape,
} from "./prop-recipe";
import { PropViewport, type GizmoMode } from "./prop-viewport";
import type { Transform, XYZ } from "./scene-editor";

const TRANSFORM_FIELDS = [["position", "translate"], ["rotation", "rotate"], ["scale", "scale"]] as const;
const AXES = ["X", "Y", "Z"] as const;
const mobile = "pointer-coarse:min-h-11";

function saveFile(blob: Blob, filename: string) {
  const local = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = local;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(local), 1000);
}

export function PropBuilder({ history, setHistory, titleRef }: {
  history: PropHistory;
  setHistory: Dispatch<SetStateAction<PropHistory>>;
  titleRef?: Ref<HTMLHeadingElement>;
}) {
  const copy = PROP_COPY[useLocale() === "ko" ? "ko" : "en"];
  const viewer = STUDIO_COPY[useLocale() === "ko" ? "ko" : "en"];
  const [picked, setPicked] = useState<number[]>([]);
  const [multi, setMulti] = useState(false);
  const [snap, setSnap] = useState(false);
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [fitRequest, setFitRequest] = useState(history.recipe.nodes.length ? 1 : 0);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState<{ text: string; error?: boolean }>();
  const file = useRef<HTMLInputElement>(null);
  const { recipe } = history;
  const rows = flattenProp(recipe.nodes);
  const selection = picked.filter((id) => rows.some(({ node }) => node.id === id));
  const selected = selection.length === 1 ? findProp(recipe.nodes, selection[0]) : undefined;
  const filename = safePropFilename(recipe.title);

  function edit(change: (project: PropRecipe) => PropRecipe) {
    setHistory((previous) => changeProp(previous, change(previous.recipe)));
    setStatus(undefined);
  }

  function add(shape: PropShape) {
    const count = rows.filter(({ node }) => node.kind === "part" && node.shape === shape).length;
    const result = addPropPart(recipe, shape, `${copy[shape]} ${count + 1}`);
    if (!result) return;
    edit(() => result.recipe);
    setPicked([result.id]);
  }

  function choose(id: number, extend = false) {
    setPicked((current) => extend || multi
      ? current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]
      : [id]);
  }

  function group() {
    const count = rows.filter(({ node }) => node.kind === "group").length;
    const result = groupPropNodes(recipe, selection, `${copy.group} ${count + 1}`);
    if (!result) {
      setStatus({ text: copy.tooWide, error: true });
      return;
    }
    edit(() => result.recipe);
    setPicked([result.id]);
    setMulti(false);
    setStatus({ text: copy.combined });
  }

  function updateNode(id: number, amend: (part: PropNode) => PropNode) {
    edit((previous) => replacePropNode(previous, id, amend));
  }

  function transform(id: number, next: Transform) {
    const node = findProp(recipe.nodes, id);
    if (!node || TRANSFORM_FIELDS.every(([field]) => node.transform[field].every((n, axis) => n === next[field][axis]))) return;
    updateNode(id, (part) => ({ ...part, transform: next }));
  }

  async function downloadGlb() {
    if (!recipe.nodes.length) return;
    setExporting(true);
    const model = buildPropObject(recipe);
    try {
      saveFile(await encodeModel(model), `${filename}.glb`);
      setStatus({ text: copy.exported });
    } catch {
      setStatus({ text: copy.failed, error: true });
    } finally {
      disposeGeneratedModel(model);
      setExporting(false);
    }
  }

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const chosen = input.files?.[0];
    input.value = "";
    if (!chosen) return;
    try {
      const next = chosen.size > MAX_FILE_BYTES ? null : parsePropRecipe(await chosen.text());
      if (next) {
        edit(() => next);
        setPicked([]);
        setFitRequest((n) => n + 1);
        setStatus({ text: copy.opened });
        return;
      }
    } catch {}
    setStatus({ text: copy.invalid, error: true });
  }

  return <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[12rem_minmax(0,1fr)_17rem] xl:grid-rows-[auto_1fr] 2xl:grid-cols-[13rem_minmax(0,1fr)_18rem]">
    <MonoCard role="region" aria-label={copy.add} className="min-w-0 self-start space-y-2.5 p-3.5 md:col-start-1 xl:row-start-1">
      <SectionHeader size="sm">{copy.add}</SectionHeader>
      <div className="grid grid-cols-3 gap-1.5 xl:grid-cols-2">
        {PROP_SHAPES.map((shape) => <Button key={shape} variant="outline" size="sm" className={`min-h-9 px-1.5 ${mobile}`}
          disabled={rows.length >= PROP_LIMIT} onClick={() => add(shape)}>{copy[shape]}</Button>)}
      </div>
    </MonoCard>

    <MonoCard className="min-w-0 self-start overflow-hidden md:col-span-2 xl:col-span-1 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
        <SectionHeader ref={titleRef} tabIndex={-1} size="md">{recipe.title || copy.design}</SectionHeader>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="outline" size="sm" className={mobile} disabled={!history.undo.length} onClick={() => { setHistory(undoProp); setPicked([]); }}>{copy.undo}</Button>
          <Button variant="outline" size="sm" className={mobile} disabled={!history.redo.length} onClick={() => { setHistory(redoProp); setPicked([]); }}>{copy.redo}</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-3.5 py-2.5">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={copy.modes}>
          {TRANSFORM_FIELDS.map(([label, item]) => <Button key={item} size="sm" variant={mode === item ? "default" : "outline"} className={mobile}
            aria-pressed={mode === item} onClick={() => setMode(item)}>{copy[label]}</Button>)}
          <Button variant={snap ? "secondary" : "ghost"} size="sm" className={mobile} aria-pressed={snap} onClick={() => setSnap(!snap)}>{copy.snap}</Button>
        </div>
        <Button variant="outline" size="sm" className={mobile} onClick={() => setFitRequest((i) => i + 1)}>{copy.fit}</Button>
      </div>
      <div className="relative bg-[#303944]">
        <PropViewport nodes={recipe.nodes} selection={selection} mode={mode} fitRequest={fitRequest} snap={snap}
          onPick={choose} onTransform={transform} label={copy.canvas} unavailable={viewer.unavailable} />
        {!rows.length && <p className="pointer-events-none absolute inset-x-4 top-5 mx-auto w-fit max-w-full rounded-control bg-background px-3 py-2 text-sm text-foreground">{copy.empty}</p>}
      </div>
      <p className="px-3.5 py-3 text-xs text-muted-foreground">{copy.guide}</p>
    </MonoCard>

    <MonoCard role="region" aria-label={copy.parts} className="min-w-0 self-start space-y-2.5 p-3.5 md:col-start-1 xl:row-start-2">
      <div className="flex items-baseline justify-between gap-1.5">
        <SectionHeader size="sm">{copy.parts}</SectionHeader>
        <span className="text-xs tabular-nums text-muted-foreground">{copy.count(rows.length)}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button variant={multi ? "secondary" : "outline"} size="sm" className={`px-2 ${mobile}`} disabled={!rows.length}
          aria-pressed={multi} onClick={() => setMulti((value) => !value)}>{copy.multi}</Button>
        <Button variant="outline" size="sm" className={`px-2 ${mobile}`} disabled={!canGroupProp(recipe, selection)} onClick={group}>{copy.combine}</Button>
      </div>
      {multi && <p className="text-xs text-muted-foreground">{copy.selectionHint}</p>}
      {rows.length > 0 && <ul className="max-h-[18rem] space-y-1 overflow-y-auto px-0.5 py-0.5">
        {rows.map(({ node, depth }) => <li key={node.id} style={{ marginInlineStart: Math.min(depth, 5) * .44 + "rem" }}>
          <Button variant={selection.includes(node.id) ? "secondary" : "ghost"} size="sm" className={`w-full min-w-0 justify-start px-2 text-start ${mobile}`}
            aria-pressed={selection.includes(node.id)} title={node.label} onClick={(event) => choose(node.id, event.shiftKey || event.ctrlKey || event.metaKey)}>
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-sm border border-control-border ${node.kind === "group" ? "bg-transparent" : "bg-foreground/30"}`} />
            <span className="truncate">{node.label}</span>
          </Button>
        </li>)}
      </ul>}
      <div className="flex flex-wrap gap-1.5">
        <Button variant="ghost" size="sm" className={`px-1.5 ${mobile}`} disabled={!selection.length} onClick={() => {
          edit((current) => deletePropNodes(current, selection));
          setPicked([]);
        }}>{copy.remove}</Button>
        <Button variant="ghost" size="sm" className={`px-1.5 ${mobile}`} disabled={!rows.length && !recipe.title} onClick={() => {
          edit(newPropRecipe);
          setPicked([]);
          setFitRequest((n) => n + 1);
        }}>{copy.startOver}</Button>
      </div>
    </MonoCard>

    <div className="min-w-0 space-y-4 md:col-start-2 md:row-start-3 xl:col-start-3 xl:row-span-2 xl:row-start-1">
      <MonoCard role="region" aria-label={copy.attributes} className="space-y-3 p-3.5">
        <SectionHeader size="sm">{copy.attributes}</SectionHeader>
        {!selected ? <p className="text-sm text-muted-foreground">{copy.unselected}</p> : <>
          <label className="block space-y-1 text-xs font-medium text-muted-foreground">
            <span>{copy.partName}</span>
            <Input key={`${selected.id}:${selected.label}`} maxLength={64} defaultValue={selected.label}
              onBlur={(event) => {
                const label = event.currentTarget.value.trim();
                if (label && label !== selected.label) updateNode(selected.id, (node) => ({ ...node, label }));
                else event.currentTarget.value = selected.label;
              }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          </label>
          {TRANSFORM_FIELDS.map(([field]) => <fieldset key={field} className="grid min-w-0 grid-cols-3 gap-1.5">
            <legend className="pb-1 text-xs font-semibold">{copy[field]}</legend>
            {AXES.map((axis, index) => {
              const current = selected.transform[field][index];
              return <label key={axis} className="min-w-0 text-xs text-muted-foreground">
                {axis}
                <Input key={`${selected.id}:${current}`} type="number" step={field === "rotation" ? "1" : ".05"}
                  aria-label={`${copy[field]} ${axis}`} {...PROP_TRANSFORM_LIMITS[field]} className="mt-0.5 px-1 font-mono" defaultValue={current}
                  onBlur={(event) => {
                    const n = event.currentTarget.valueAsNumber;
                    const next = Number.isFinite(n) ? normalizePropAxis(field, n) : current;
                    const values: XYZ = [...selected.transform[field]];
                    values[index] = next;
                    if (next !== current) transform(selected.id, { ...selected.transform, [field]: values });
                    else event.currentTarget.value = String(current);
                  }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
              </label>;
            })}
          </fieldset>)}
          {selected.kind === "part" && <div className="grid grid-cols-[minmax(0,1fr)_4rem] items-end gap-2 border-t border-border pt-3">
            <ChoiceField label={copy.finish} value={selected.finish} options={PROP_FINISHES.map((value) => ({ value, label: copy[value] }))}
              onChange={(finish) => updateNode(selected.id, (node) => node.kind === "part" ? { ...node, finish } : node)} />
            <label className="space-y-1 text-xs text-muted-foreground">
              <span>{copy.color}</span>
              <Input type="color" value={selected.color} className="h-11 cursor-pointer px-1.5"
                onChange={(event) => {
                  const color = event.currentTarget.value;
                  updateNode(selected.id, (node) => node.kind === "part" ? { ...node, color } : node);
                }} />
            </label>
          </div>}
        </>}
      </MonoCard>

      <MonoCard role="region" aria-label={copy.files} className="space-y-2.5 p-3.5">
        <SectionHeader size="sm">{copy.files}</SectionHeader>
        <label className="block space-y-1 text-xs font-medium text-muted-foreground">
          <span>{copy.name}</span>
          <Input key={recipe.title} maxLength={72} defaultValue={recipe.title} placeholder={copy.design} onBlur={(event) => {
            const title = event.currentTarget.value.trim();
            if (title !== recipe.title) edit((previous) => ({ ...previous, title }));
          }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </label>
        <Button className={`w-full ${mobile}`} disabled={exporting || !rows.length}
          onClick={() => void downloadGlb()}>{exporting ? copy.exporting : copy.glb}</Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" className={`px-1.5 ${mobile}`} onClick={() => {
            saveFile(new Blob([JSON.stringify(recipe, null, 2) + "\n"], { type: "application/json" }), `${filename}.json`);
            setStatus({ text: copy.saved });
          }}>{copy.save}</Button>
          <Button variant="outline" size="sm" className={`px-1.5 ${mobile}`} onClick={() => file.current?.click()}>{copy.open}</Button>
          <Input type="file" ref={file} hidden accept=".json,application/json" onChange={open} />
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.filesHint}</p>
        <p role="status" className={status ? `text-xs ${status.error ? "text-destructive" : "text-muted-foreground"}` : "sr-only"}>{status?.text}</p>
      </MonoCard>
    </div>
  </div>;
}
