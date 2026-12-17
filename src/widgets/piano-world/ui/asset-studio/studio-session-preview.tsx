"use client";

import { ErrorBoundary } from "@suspensive/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { MonoCard } from "@/shared/ui/mono-card";
import { SectionHeader } from "@/shared/ui/section-header";
import { AssetStage, HOME_VIEW, type Asset, type StageHandle } from "./asset-stage";
import { ANGLES, type ModelReview } from "./model-review";
import { inspectGlb, MAX_GLB_BYTES } from "./glb-validation.mjs";
import { LIGHTS, type Light } from "./studio-lighting";
import { downloadStudioFile } from "./studio-ui";
import { renderPng, type RenderBridge } from "./studio-render";
import { clamp, orbitView } from "./inspection-controls";

const PREFIX = "/__studio/preview/";
const texts = {
  ko: {
    open: "내 GLB 열기", resume: "세션 모델 보기", invalid: "메시와 텍스처가 내장된 24MB 이하 GLB를 선택해 주세요.",
    light: "조명", studio: "스튜디오", dusk: "노을", night: "야간", reflections: "환경광 반사", quarter: "사선", back: "후면",
    sheet: "검수표 PNG", sheetHelp: "4개 각도와 3가지 조명을 한 장에 저장", render: "Full HD 렌더", transparent: "투명 배경",
    renderHelp: "Blender Cycles가 선택한 조명과 각도로 전체 모델을 화면에 맞춰 렌더합니다.",
    busy: "이 컴퓨터에서 Blender로 렌더링 중…", done: "PNG를 저장했습니다.", cancel: "취소", stopped: "렌더링을 취소했어요.",
    failed: "이미지를 만들지 못했어요. 모델과 로컬 서버 연결을 확인해 주세요.",
    missing: "Blender를 찾지 못했어요. KORDI_BLENDER에 실행 파일 경로를 설정해 주세요.",
    pairing: "Full HD 렌더는 ‘AI로 만들기’에서 로컬 연결 코드를 입력한 후 사용할 수 있어요.",
    occupied: "다른 렌더가 진행 중이에요.", expired: "2분이 지나 렌더링을 중단했어요.",
    triangles: "삼각형", materials: "재질", textures: "텍스처", color: "정점 색상", shapes: "변형", none: "없음",
    noMeshes: "표시할 삼각형이 없어요.", noSheet: "검수표를 만들지 못했어요.",

    title: "세션 미리보기", help: "Codex에서 모델을 보내면 여기에 자동으로 나타납니다. 게임 에셋에는 저장되지 않아요.",
    waiting: "세션에서 보낸 모델을 기다리고 있어요.", offline: "로컬 검사소에 연결하지 못했어요. 다시 연결하는 중이에요.",
    loading: "3D 모델을 불러오는 중…", error: "이 모델을 3D로 표시하지 못했어요.",
    returned: "검수실로 돌아가기", download: "GLB 저장", front: "정면", side: "측면", reset: "시점 초기화",
    zoomIn: "확대", zoomOut: "축소", controls: "카메라 조작", orbit: "드래그해서 돌려보세요.", received: "모델을 받았어요",
  },
  en: {
    open: "Open local GLB", resume: "Show session model", invalid: "Choose a self-contained GLB up to 24 MB.",
    light: "Lighting", studio: "Studio", dusk: "Dusk", night: "Night", reflections: "Environment reflections", quarter: "¾ view", back: "Back",
    sheet: "Review sheet PNG", sheetHelp: "Save four angles in three lighting setups", render: "Full HD render", transparent: "Transparent background",
    renderHelp: "Blender Cycles fits the entire model to the frame with the selected lighting and angle.",
    busy: "Rendering locally in Blender…", done: "PNG saved.", cancel: "Cancel", stopped: "Render canceled.",
    failed: "Export failed. Check the model and local server connection.",
    missing: "Blender not found. Set KORDI_BLENDER to the executable path.",
    pairing: "Connect your local bridge in the AI creation tab to use Full HD rendering.",
    occupied: "Another render is running.", expired: "Render stopped after two minutes.",
    triangles: "Triangles", materials: "Materials", textures: "Textures", color: "Vertex color", shapes: "Morphs", none: "None",
    noMeshes: "No visible triangles.", noSheet: "Could not create a review sheet.",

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

export function StudioModelPreview({ snapshot, locale, modelUrl, editorCanvas, bridge, gameAsset, staticOnly, inspector }: {
  snapshot: Omit<StudioSnapshot, "publishedAt"> & { publishedAt?: string }; locale: "ko" | "en"; modelUrl: string; editorCanvas?: { background: string; grid: boolean };
  bridge?: RenderBridge; gameAsset?: Asset; staticOnly?: boolean; inspector?: boolean;
}) {
  const copy: Copy = texts[locale];
  const [view, setView] = useState(HOME_VIEW);
  const [light, setLight] = useState<Light>("studio");
  const [reflections, setReflections] = useState(true);
  const [transparent, setTransparent] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [review, setReview] = useState<ModelReview>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const stage = useRef<StageHandle>(null);
  const frame = useRef(0);
  const renderJob = useRef<AbortController | null>(null);
  const asset = useMemo<Asset>(() => ({
    kind: "session-glb", id: snapshot.revision, url: modelUrl, reflections, onLoad: setReview,
  }), [snapshot.revision, modelUrl, reflections]);
  const stats = review?.stats;
  const ready = gameAsset ? sceneReady : Boolean(stats?.triangles);
  const unpaired = bridge && !bridge.code;
  const baseName = snapshot.file.replace(/\.glb$/i, "");
  useEffect(() => () => { renderJob.current?.abort(); }, []);

  function saveScene() {
    stage.current?.png(blob => {
      if (blob) downloadStudioFile(blob, baseName + "-game.png");
      setMessage(blob ? copy.done : copy.failed);
    });
  }

  async function exportSheet() {
    if (!review) return;
    try {
      const blob = await review.sheet(snapshot.label, copy);
      downloadStudioFile(blob, baseName + "-review.png");
      setMessage(copy.done);
    } catch { setMessage(copy.noSheet); }
  }

  async function render() {
    if (renderJob.current || unpaired) return;
    const job = new AbortController();
    renderJob.current = job;
    setBusy(true);
    setMessage("");
    try {
      const png = await renderPng(modelUrl, bridge, view, light, transparent, job.signal);
      job.signal.throwIfAborted();
      downloadStudioFile(png, baseName + "-" + light + ".png");
      setMessage(copy.done);
    } catch (error) {
      const failures: Record<string, string> = { "503": copy.missing, "504": copy.expired, "409": copy.occupied, "403": copy.pairing };
      setMessage(job.signal.aborted ? copy.stopped : (error instanceof Error && failures[error.message]) || copy.failed);
    } finally {
      renderJob.current = null;
      setBusy(false);
    }
  }

  const status = <p role="status" className="text-xs text-muted-foreground">{busy ? copy.busy : message || (gameAsset || staticOnly ? "" : unpaired ? copy.pairing : copy.renderHelp)}</p>;
  const actions = <div className="flex flex-wrap items-center justify-between gap-2 bg-card px-4 py-3">
    {!inspector && <div className="min-w-0 break-words">
      <SectionHeader as="h2" size="md">{snapshot.label}</SectionHeader>
      {!gameAsset && <p className="text-xs text-muted-foreground">{snapshot.file} · {(snapshot.bytes / 1024).toFixed(1)} KiB</p>}
    </div>}
    {gameAsset ? <Button type="button" size="sm" disabled={!ready} onClick={saveScene}>
      {locale === "ko" ? "게임 화면 PNG" : "Save game view"}
    </Button> : <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2">
        <a className={buttonVariants({ variant: "outline", size: "sm" })} href={modelUrl} download={snapshot.file}>{copy.download}</a>
        <Button type="button" size="sm" variant="outline" disabled={!ready} title={copy.sheetHelp} onClick={exportSheet}>{copy.sheet}</Button>
      </div>
      {!staticOnly && <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={transparent} disabled={busy} onChange={(event) => setTransparent(event.target.checked)} />
          {copy.transparent}
        </label>
        {busy ? <Button type="button" size="sm" variant="outline" onClick={() => renderJob.current?.abort()}>{copy.cancel}</Button> :
          <Button type="button" size="sm" disabled={!ready || unpaired} title={unpaired ? copy.pairing : copy.renderHelp}
            onClick={render}>{copy.render}</Button>}
      </div>}
    </div>}
  </div>;
  return <MonoCard as="section" aria-label={snapshot.label}
    className={inspector ? "min-w-0 overflow-hidden rounded-none border-0" : "min-w-0 overflow-hidden"}>
    {!inspector && actions}
    <ErrorBoundary fallback={() => <p role="status" className="border-t border-border bg-card px-4 py-12 text-center">{copy.error}</p>}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-card px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-muted-foreground">{copy.light}</span>
          {LIGHTS.map((id) => <Button key={id} type="button" size="sm" aria-pressed={light === id}
            variant={light === id ? "default" : "outline"} onClick={() => setLight(id)}>{copy[id]}</Button>)}
          {!gameAsset && <label className="ml-1 flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={reflections} onChange={(event) => setReflections(event.target.checked)} />
            {copy.reflections}
          </label>}
        </div>
        {!inspector && status}
      </div>
      <div aria-label={snapshot.label} role="img" className="relative h-[var(--stage-height,clamp(18rem,51dvh,40rem))] min-h-52 touch-none cursor-grab active:cursor-grabbing"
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
        <AssetStage editorCanvas={editorCanvas} asset={gameAsset ?? asset} view={view} light={light} clip="idle" playing={false} frameRef={frame} handleRef={stage}
          onFrame={ignore} onReady={ignore} onNodes={gameAsset ? rows => setSceneReady(rows.length > 1) : undefined}
          unavailable={copy.error} />
        {!ready && <p role="status" className="pointer-events-none absolute left-4 top-4 bg-card px-2 py-1 text-sm">{stats ? copy.noMeshes : copy.loading}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-card px-4 py-2">
        <div role="group" aria-label={copy.controls} className="flex flex-wrap items-center gap-1.5">
          {ANGLES.map(({ id, yaw, pitch }) => <Button key={id} type="button" size="sm" variant={view.yaw === yaw && view.pitch === pitch ? "secondary" : "outline"}
            aria-pressed={view.yaw === yaw && view.pitch === pitch} onClick={() => setView((v) => ({ ...v, yaw, pitch }))}>{copy[id]}</Button>)}
          <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom + 10, 35, 200) }))}>{copy.zoomIn}</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom - 10, 35, 200) }))}>{copy.zoomOut}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setView(HOME_VIEW)}>{copy.reset}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{copy.orbit}</p>
      </div>
      {stats && <p className="break-words border-t border-border bg-sidebar px-4 py-2 text-xs tabular-nums text-muted-foreground">
        {copy.triangles} {stats.triangles.toLocaleString(locale)} · {copy.materials} {stats.materials} · {copy.textures} {stats.textures}
        {" · "}{copy.color} {stats.colored ? stats.colored + "/" + stats.meshes : copy.none}
        {" · "}{copy.shapes} {stats.shapes.slice(0, 4).join(", ") || copy.none}{stats.shapes.length > 4 && "…"}
      </p>}
    </ErrorBoundary>
    {inspector && <>
      {actions}
      <div className="px-4 pb-3 empty:hidden">{status}</div>
    </>}
  </MonoCard>;
}


function ignore() {}

export function StudioSessionPreview({ locale }: { locale: "ko" | "en" }) {
  const copy = texts[locale];
  const [snapshot, setSnapshot] = useState<StudioSnapshot | null>(null);
  const [local, setLocal] = useState<{ snapshot: StudioSnapshot; url: string }>();
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local.url); }, [local]);
  async function openFile(file: File) {
    const current = ++version.current;
    try {
      if (!/\.glb$/i.test(file.name) || file.size > MAX_GLB_BYTES) throw new Error();
      inspectGlb(new Uint8Array(await file.arrayBuffer()));
      if (version.current !== current) return;
      setLocal({ url: URL.createObjectURL(file), snapshot: { revision: crypto.randomUUID(), file: file.name,
        label: file.name.slice(0, -4), bytes: file.size, publishedAt: new Date().toISOString() } });
      setInvalid(false);
    } catch { if (current === version.current) setInvalid(true); }
  }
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
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept=".glb" hidden onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void openFile(file);
          event.target.value = "";
        }} />
        <Button type="button" variant="outline" onClick={() => input.current?.click()}>{copy.open}</Button>
        {local && <Button type="button" variant="outline" onClick={() => {
          version.current++; setLocal(undefined); setInvalid(false);
        }}>{copy.resume}</Button>}
        <a className={buttonVariants({ variant: "outline" })} href={locale === "ko" ? "?preview=library" : "?preview=library&lang=en"}>
          {locale === "ko" ? "에셋 라이브러리" : "Asset library"}
        </a>
        <a className={buttonVariants({ variant: "ghost" })} href={locale === "en" ? "?lang=en" : "./"}>{copy.returned}</a>
      </div>
    </header>
    {invalid && <p role="alert" className="mb-3 text-destructive">{copy.invalid}</p>}
    {!local && <p role="status" className={snapshot && !offline ? "sr-only" : "mb-4 text-sm text-muted-foreground"}>
      {offline ? copy.offline : snapshot ? `${copy.received} · ${snapshot.label}` : copy.waiting}
    </p>}
    {local ? <StudioModelPreview key={local.snapshot.revision} snapshot={local.snapshot} modelUrl={local.url} locale={locale} />
      : snapshot && <StudioModelPreview key={snapshot.revision} snapshot={snapshot} locale={locale}
      modelUrl={`${PREFIX}model.glb?revision=${encodeURIComponent(snapshot.revision)}`} />}
  </main>;
}
