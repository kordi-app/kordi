"use client";

import { useMemo, useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { ListBox } from "@/shared/ui/list-box";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { cn } from "@/shared/lib/utils";
import type { StudioCopy } from "./copy";
import type { NodeRow, Selection, Transform } from "./scene-editor";

const PAGE_SIZE = 72;
const AXES = ["X", "Y", "Z"] as const;
const fmt = (value: number) => Number(value.toFixed(3)).toString();

export function SceneList({ copy, nodes, selection, onSelect, className }: {
  copy: StudioCopy;
  nodes: NodeRow[];
  selection: Selection | null;
  onSelect: (selection: Selection) => void;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const searched = query.trim().toLowerCase();
  const filtered = useMemo(() => searched ? nodes.filter((node) => (node.depth === 0 ? copy.assetRoot : node.path).toLowerCase().includes(searched)) : nodes,
    [nodes, searched, copy.assetRoot]);
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const index = Math.min(page, Math.max(0, pageCount - 1));
  const rows = filtered.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE);
  const selectedId = rows.find((row) => row.id === selection?.id)?.id;

  return <MonoCard role="region" aria-label={copy.objects} className={cn("min-w-0 self-start space-y-2.5 p-3.5", className)}>
    <div className="flex items-baseline justify-between gap-2">
      <SectionHeader size="sm">{copy.objects}</SectionHeader>
      <span className="text-xs tabular-nums text-muted-foreground">{filtered.length} / {nodes.length}</span>
    </div>
    <Input aria-label={copy.objectSearch} placeholder={copy.objectSearch} type="search" value={query}
      onChange={(event) => { setQuery(event.currentTarget.value); setPage(0); }} />
    {rows.length > 0 ? <ListBox className="h-44 font-mono text-xs" aria-label={copy.objectList} value={selectedId} placeholder={copy.unselected}
      onValueChange={(id) => onSelect({ id })}>
      {rows.map((row) => <option key={row.id} title={row.depth === 0 ? copy.assetRoot : row.path} value={row.id}>
        {"  ".repeat(row.depth)}{row.depth === 0 ? copy.assetRoot : row.label}{row.instances > 0 ? ` ×${row.instances}` : ""}
      </option>)}
    </ListBox> : <p className="py-3 text-sm text-muted-foreground" role="status">{copy.noObjects}</p>}
    {pageCount > 1 && <div className="flex items-center justify-between gap-1">
      <Button variant="outline" size="icon-sm" className="pointer-coarse:size-11" aria-label={copy.previousPage}
        disabled={index === 0} onClick={() => setPage(index - 1)}>←</Button>
      <span className="text-xs tabular-nums text-muted-foreground">{index + 1} / {pageCount}</span>
      <Button variant="outline" size="icon-sm" className="pointer-coarse:size-11" aria-label={copy.nextPage}
        disabled={index + 1 >= pageCount} onClick={() => setPage(index + 1)}>→</Button>
    </div>}
  </MonoCard>;
}

export function ObjectInspector({ copy, node, selection, transform, onSelect, onChange, onFocus, onReset }: {
  copy: StudioCopy;
  node?: NodeRow;
  selection: Selection | null;
  transform: Transform | null;
  onSelect: (selection: Selection) => void;
  onChange: (field: keyof Transform, index: number, value: number) => void;
  onFocus: () => void;
  onReset: () => void;
}) {
  return <MonoCard role="region" aria-label={copy.inspector} className="min-w-0 space-y-3 p-3.5">
    <SectionHeader size="sm">{copy.inspector}</SectionHeader>
    {node && selection && transform ? <>
      <div role="status">
        <p className="break-words text-sm font-medium">{node.depth === 0 ? copy.assetRoot : node.label}{selection.instance !== undefined ? ` #${selection.instance + 1}` : ""}</p>
        {node.path !== node.label && <p className="mt-0.5 break-words text-xs text-muted-foreground">{node.path}</p>}
      </div>
      {node.instances > 0 && <div className="flex flex-wrap items-end gap-2">
        <label className="block max-w-36 min-w-0 text-xs font-medium">
          {copy.instance}
          <Input key={`${selection.id}:${selection.instance}`} className="mt-1" type="number" min={1} max={node.instances}
            defaultValue={selection.instance === undefined ? "" : selection.instance + 1} placeholder={`1–${node.instances}`}
            onBlur={(event) => {
              const value = event.currentTarget.valueAsNumber;
              if (!Number.isInteger(value)) return;
              onSelect({ id: selection.id, instance: Math.min(Math.max(value, 1), node.instances) - 1 });
            }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </label>
        <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={() => onSelect({ id: selection.id })}>{copy.instanceGroup}</Button>
      </div>}
      {([ ["position", "move"], ["rotation", "rotate"], ["scale", "scale"] ] as const).map(([field, title]) => <fieldset key={field} className="grid min-w-0 grid-cols-3 gap-1.5">
        <legend className="pb-1 text-xs font-semibold">{copy[title]}</legend>
        {AXES.map((axis, i) => <label key={axis} className="min-w-0 text-xs text-muted-foreground">
          {axis}
          <Input aria-label={`${copy[title]} ${axis}`} key={`${selection.id}:${selection.instance}:${fmt(transform[field][i])}`}
            className="mt-0.5 px-1.5 font-mono" type="number" step="any" defaultValue={fmt(transform[field][i])}
            onBlur={(event) => {
              const value = event.currentTarget.valueAsNumber;
              if (Number.isFinite(value)) onChange(field, i, value);
              else event.currentTarget.value = fmt(transform[field][i]);
            }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        </label>)}
      </fieldset>)}
      <div className="flex flex-wrap gap-1.5 border-t border-border pt-2">
        <Button variant="outline" size="sm" className="pointer-coarse:min-h-11" onClick={onFocus}>{copy.frameSelection}</Button>
        <Button variant="ghost" size="sm" className="pointer-coarse:min-h-11" onClick={onReset}>{copy.resetObject}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{copy.previewOnly}</p>
    </> : <p className="text-sm text-muted-foreground">{copy.unselected}</p>}
  </MonoCard>;
}
