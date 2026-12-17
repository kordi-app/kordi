"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Play, Square } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { createStudioRenderer, modelUrl, studioArchive, type LibraryModel, type RenderResult } from "./library-render";
import { LIGHTS, type Light } from "./studio-lighting";
import { renderPng, type RenderBridge } from "./studio-render";
import { HOME_VIEW } from "./asset-stage";
import { downloadStudioFile } from "./studio-ui";

const select = "h-8 rounded-control border border-border bg-card px-2 text-xs focus-visible:outline-2";
const lighting = { studio: "스튜디오", dusk: "노을", night: "야간" };
type Progress = { total: number; current: string; finished: number; stopped?: boolean };
type ImageResult = RenderResult & { url: string };

export function LibraryBatch({ locale, selected, bridge, staticOnly, onBusy, children }: {
  locale: "ko" | "en"; selected: LibraryModel[]; bridge?: RenderBridge; staticOnly: boolean;
  onBusy: (value: boolean) => void; children: React.ReactNode;
}) {
  const ko = locale === "ko";
  const [cycles, setCycles] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [light, setLight] = useState<Light>("studio");
  const [progress, setProgress] = useState<Progress>();
  const [packing, setPacking] = useState(false);
  const [results, setResults] = useState<ImageResult[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const job = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const running = Boolean(progress?.current);
  const unpaired = bridge && !bridge.code;
  const busy = running || packing;
  const unsaved = busy || (!saved && results.length > 0);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  useEffect(() => {
    const pool = urls.current;
    return () => {
      job.current?.abort();
      pool.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  async function start() {
    if (!selected.length || job.current || packing || (cycles && unpaired)) return;
    if (unsaved && !window.confirm(ko ? "이전 렌더 결과를 지우고 새로 시작할까요?" : "Replace the previous renders?")) return;
    const controller = new AbortController();
    const { signal } = controller;
    job.current = controller;
    onBusy(true);
    setSaved(false);
    setError("");
    setFailed([]);
    urls.current.forEach(url => URL.revokeObjectURL(url));
    urls.current.clear();
    setResults([]);
    let renderer: ReturnType<typeof createStudioRenderer> | undefined;
    const total = selected.length;
    let finished = 0;
    try {
      if (!cycles) renderer = createStudioRenderer(1280);
      for (const model of selected) {
        if (signal.aborted) break;
        setProgress({ total, current: model[locale], finished });
        try {
          const png = renderer ? await renderer.render(model, signal, light, transparent) :
            await renderPng(modelUrl(model), bridge, HOME_VIEW, light, transparent, signal, model.revision);
          signal.throwIfAborted();
          const url = URL.createObjectURL(png);
          urls.current.add(url);
          setResults(items => [...items, { model, png, url }]);
        } catch (cause) {
          if (signal.aborted) break;
          setFailed(items => [...items, model[locale]]);
          if (cycles && (cause instanceof TypeError || (cause instanceof Error && ["403", "409", "503"].includes(cause.message)))) {
            setError(ko ? "로컬 Blender 연결과 진행 중인 작업을 확인해 주세요." : "Check your local Blender connection and active jobs.");
            break;
          }
        }
        finished++;
      }
    } catch {
      setError(ko ? "브라우저에서 WebGL을 시작하지 못했습니다." : "WebGL is unavailable.");
    } finally {
      renderer?.dispose();
      job.current = null;
      setProgress({ total, current: "", finished, stopped: signal.aborted });
      onBusy(false);
    }
  }

  async function save() {
    setPacking(true);
    onBusy(true);
    try {
      downloadStudioFile(await studioArchive(results), "kordi-" + results.length + ".zip");
      setSaved(true);
    }
    catch { setError(ko ? "ZIP을 만들지 못했습니다." : "Could not create the ZIP archive."); }
    finally { setPacking(false); onBusy(false); }
  }

  return <div className="space-y-2 rounded-card border border-border bg-sidebar px-3 py-2.5 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={ko ? "렌더 방식" : "Renderer"} className={select} disabled={busy} value={cycles ? "cycles" : "web"}
          onChange={event => setCycles(event.target.value === "cycles")}>
          <option value="web">{ko ? "빠른 렌더" : "Quick"} · 1280×960</option>
          {!staticOnly && <option value="cycles" disabled={unpaired}>Cycles · 1920×1080</option>}
        </select>
        <select aria-label={ko ? "일괄 조명" : "Batch lighting"} className={select} disabled={busy} value={light}
          onChange={event => setLight(event.target.value as Light)}>
          {LIGHTS.map(id => <option key={id} value={id}>{ko ? lighting[id] : id}</option>)}
        </select>
        <label className="flex h-8 items-center gap-1.5">
          <input type="checkbox" checked={transparent} disabled={busy} onChange={e => setTransparent(e.target.checked)} />
          {ko ? "투명 배경" : "Transparent"}
        </label>
        {running ? <Button size="sm" variant="outline" onClick={() => job.current?.abort()}><Square />{ko ? "중지" : "Stop"}</Button> :
          <Button size="sm" disabled={packing || !selected.length || (cycles && unpaired)} onClick={start}>
            <Play />{ko ? "선택 렌더" : "Render selection"} ({selected.length})
          </Button>}
      </div>
    </div>
    {unpaired && <p className="text-muted-foreground">{ko ? "Cycles는 ‘AI로 만들기’에서 로컬 연결 후 사용할 수 있어요." : "Connect in the AI tab to use Cycles."}</p>}
    {progress && <div className="flex flex-wrap items-center gap-2">
      <p role="status" className="flex flex-wrap items-center gap-2 tabular-nums">
        {running && <progress className="h-2 w-24 accent-foreground" value={progress.finished} max={progress.total} />}
        {progress.stopped ? (ko ? "중지됨" : "Stopped") : running ? progress.current : (ko ? "렌더 결과" : "Results")}
        {" · "}{results.length} / {progress.total} {ko ? "완료" : "ready"}
      </p>
      {!running && results.length > 0 && <Button size="sm" disabled={packing} onClick={save}>
        <Download />{packing ? (ko ? "압축 중…" : "Packing…") : ko ? "ZIP 저장" : "Download ZIP"}
      </Button>}
    </div>}
    {failed.length > 0 && <p role="alert" className="text-destructive">{ko ? "렌더 실패" : "Failed"} · {failed.join(", ")}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {results.length > 0 && <details>
      <summary className="cursor-pointer py-1">{ko ? "이미지 보기 및 개별 저장" : "View and download images"}</summary>
      <div className="grid max-h-96 grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2 overflow-auto p-1">
        {results.map(({ model, url }) => <a key={model.path} href={url} download={model.id + ".png"}
          className="rounded-control border border-border bg-background p-1.5 hover:underline focus-visible:outline-2">
          <picture><img alt="" loading="lazy" className="mb-1 aspect-[4/3] w-full object-contain" src={url} /></picture>
          {model[locale]} ↓
        </a>)}
      </div>
    </details>}
  </div>;
}
