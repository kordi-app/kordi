"use client";

import { ErrorBoundary } from "@suspensive/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { AssetStage, HOME_VIEW, type Asset, type StageHandle } from "./asset-stage";
import { clamp, orbitView } from "./inspection-controls";

const PREFIX = "/__studio/preview/";
const texts = {
  ko: {
    title: "세션 미리보기", help: "Codex에서 모델을 보내면 여기에 자동으로 나타납니다. 게임 에셋에는 저장되지 않아요.",
    waiting: "세션에서 보낸 모델을 기다리고 있어요.", offline: "로컬 검사소에 연결하지 못했어요. 다시 연결하는 중이에요.",
    loading: "3D 모델을 불러오는 중…", error: "이 모델을 3D로 표시하지 못했어요.",
    returned: "검수실로 돌아가기", download: "GLB 저장", front: "정면", side: "측면", reset: "시점 초기화",
    zoomIn: "확대", zoomOut: "축소", controls: "카메라 조작", orbit: "드래그해서 돌려보세요.", received: "모델을 받았어요",
  },
  en: {
    title: "Session preview", help: "Models sent from Codex appear here automatically. Game assets are not changed.",
    waiting: "Waiting for a model from your session.", offline: "The local studio is unavailable. Reconnecting…",
    loading: "Loading 3D model…", error: "This 3D model could not be displayed.",
    returned: "Back to studio", download: "Save GLB", front: "Front", side: "Side", reset: "Reset view",
    zoomIn: "Zoom in", zoomOut: "Zoom out", controls: "Camera controls", orbit: "Drag to rotate the view.", received: "Received model",
  },
} as const;

export type StudioSnapshot = { revision: string; label: string; file: string; bytes: number; publishedAt: string };
type Copy = (typeof texts)[keyof typeof texts];

function isSnapshot(value: unknown): value is StudioSnapshot {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return typeof data.revision === "string" && /^[a-f0-9-]{36}$/.test(data.revision) &&
    typeof data.label === "string" && typeof data.file === "string" && typeof data.bytes === "number" &&
    typeof data.publishedAt === "string" && Number.isFinite(Date.parse(data.publishedAt));
}

export function StudioModelPreview({ snapshot, locale, modelUrl, editorCanvas }: {
  snapshot: StudioSnapshot; locale: "ko" | "en"; modelUrl: string; editorCanvas?: { background: string; grid: boolean };
}) {
  const copy: Copy = texts[locale];
  const [view, setView] = useState(HOME_VIEW);
  const [ready, setReady] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const stage = useRef<StageHandle>(null);
  const frame = useRef(0);
  const url = modelUrl;
  const asset = useMemo<Asset>(() => ({ kind: "session-glb", id: snapshot.revision, url }), [snapshot.revision, url]);

  return <MonoCard as="section" aria-label={snapshot.label} className="overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0 break-words">
        <SectionHeader as="h2" size="md">{snapshot.label}</SectionHeader>
        <p className="text-sm text-muted-foreground">{snapshot.file} · {(snapshot.bytes / 1024).toFixed(1)} KB</p>
      </div>
      <a className={buttonVariants({ variant: "outline" })} href={url} download={snapshot.file}>{copy.download}</a>
    </div>
    <ErrorBoundary fallback={() => <p role="status" className="border-t border-border px-4 py-12 text-center text-muted-foreground">{copy.error}</p>}>
      <div aria-label={snapshot.label} role="img" className="relative h-[clamp(18rem,55dvh,40rem)] touch-none cursor-grab bg-[#303943] active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const dx = event.clientX - drag.current.x;
          const dy = event.clientY - drag.current.y;
          drag.current = { x: event.clientX, y: event.clientY };
          setView((previous) => orbitView(previous, dx, dy));
        }} onLostPointerCapture={() => { drag.current = null; }}>
        <AssetStage editorCanvas={editorCanvas} asset={asset} view={view} light="studio" clip="idle" playing={false} frameRef={frame} handleRef={stage}
          onFrame={ignore} onReady={ignore} onNodes={(nodes) => { if (nodes.length > 1) setReady(true); }} unavailable={copy.error} />
        {!ready && <p role="status" className="pointer-events-none absolute left-4 top-4 bg-[#303943] px-2 py-1 text-sm text-white">{copy.loading}</p>}
      </div>
      <div role="group" aria-label={copy.controls} className="flex flex-wrap items-center gap-2 p-4">
        <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, yaw: 0, pitch: 8 }))}>{copy.front}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, yaw: 90, pitch: 8 }))}>{copy.side}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom + 10, 35, 200) }))}>{copy.zoomIn}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom - 10, 35, 200) }))}>{copy.zoomOut}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setView(HOME_VIEW)}>{copy.reset}</Button>
        <p className="text-sm text-muted-foreground">{copy.orbit}</p>
      </div>
    </ErrorBoundary>
  </MonoCard>;
}

function ignore() {}

export function StudioSessionPreview({ locale }: { locale: "ko" | "en" }) {
  const copy = texts[locale];
  const [snapshot, setSnapshot] = useState<StudioSnapshot | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function sync() {
      try {
        const response = await fetch(`${PREFIX}latest`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Preview is unavailable");
        const next: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (isSnapshot(next)) {
          setSnapshot((previous) => previous?.revision === next.revision ? previous : next);
        } else if (next === null) {
          setSnapshot(null);
        }
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(() => void sync(), 1200);
      }
    }
    void sync();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);

  return <main className="mx-auto min-h-dvh max-w-[1200px] bg-background p-4 text-foreground sm:p-6">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div>
        <SectionHeader as="h1" size="lg">{copy.title}</SectionHeader>
        <p className="mt-1 text-sm text-muted-foreground">{copy.help}</p>
      </div>
      <a className={buttonVariants({ variant: "ghost" })} href={locale === "en" ? "?lang=en" : "./"}>{copy.returned}</a>
    </header>
    <p role="status" className={snapshot && !offline ? "sr-only" : "mb-4 text-sm text-muted-foreground"}>
      {offline ? copy.offline : snapshot ? `${copy.received} · ${snapshot.label}` : copy.waiting}
    </p>
    {snapshot && <StudioModelPreview key={snapshot.revision} snapshot={snapshot} locale={locale}
      modelUrl={`${PREFIX}model.glb?revision=${encodeURIComponent(snapshot.revision)}`} />}
  </main>;
}
