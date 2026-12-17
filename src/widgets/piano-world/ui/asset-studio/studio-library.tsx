"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Box, ChevronLeft, ChevronRight, Focus, Map as MapIcon, RefreshCw, Search, Triangle } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { buttonVariants } from "@/shared/ui/button-variants";
import { ChoiceField } from "@/shared/ui/choice-field";
import { Input } from "@/shared/ui/input";
import { SectionHeader } from "@/shared/ui/section-header";
import { LibraryBatch } from "./library-batch";
import { createStudioRenderer, largeDownload, resource, type Catalog, type LibraryModel } from "./library-render";
import { MeasuredCard, PerformanceImport } from "./library-performance";
import type { Profile } from "./library-profile";
import { gameScenes, LibraryPreview } from "./library-scenes";
import type { RenderBridge } from "./studio-render";
import { useStudioCatalog } from "./use-studio-catalog";
import styles from "./library-drawer.module.css";

const PAGE = 18;
const groups = {
  all: ["전체", "All"], fish: ["물고기", "Fish"], wardrobe: ["캐릭터·의상", "Wardrobe"], world: ["월드", "World"],
  large: ["1 MiB 이상", "≥ 1 MiB"], measured: ["실측 모델", "Recorded"], scenes: ["게임 장면", "Game scenes"],
};
type Group = keyof typeof groups;
type Props = {
  active?: boolean; locale: "ko" | "en"; standalone?: "dev" | "static"; bridge?: RenderBridge; initial?: Catalog; build?: string;
};
const bytes = (value: number) => value >= 1048576 ? (value / 1048576).toFixed(1) + " MiB" : Math.ceil(value / 1024) + " KiB";
function matches(model: LibraryModel, group: Group, profile?: Profile) {
  if (group === "large") return largeDownload(model);
  if (group === "measured") return profile?.models.has(model.path);
  return group === "all" || model.category === group;
}

// Game icons appear immediately. Replace them with the actual current GLB, including for files without icons.
function useThumbnails(visible: LibraryModel[]) {
  const [images, setImages] = useState<Record<string, string>>({});
  const cache = useRef(new Map<string, string>());
  useEffect(() => {
    const urls = cache.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function render() {
      const pending = visible.filter(item => !cache.current.has(item.revision));
      if (!pending.length) return;
      const renderer = createStudioRenderer(384);
      try {
        for (const model of pending) {
          if (signal.aborted) break;
          try {
            const png = await renderer.render(model, signal, "studio", true);
            if (signal.aborted) break;
            const url = URL.createObjectURL(png);
            cache.current.set(model.revision, url);
            setImages(previous => ({ ...previous, [model.revision]: url }));
          } catch { /* Keep the game's icon if this model cannot be rendered. */ }
        }
      } finally { renderer.dispose(); }
    }
    const timer = window.setTimeout(() => void render().catch(() => {}), 120);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [visible]);
  return images;
}

export function StudioLibrary(props: Props) {
  const { locale, standalone, initial, build } = props;
  const ko = locale === "ko";
  const { catalog, offline, newBuild, checkedAt, refresh } = useStudioCatalog(standalone === "dev", initial, build);
  const [busy, setBusy] = useState(false);
  const heading = <>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <SectionHeader as="h2" size="lg">{ko ? "에셋 라이브러리" : "Asset library"}</SectionHeader>
        {catalog && <span className="text-xs tabular-nums text-muted-foreground">
          GLB {catalog.entries.length} · {bytes(catalog.entries.reduce((sum, item) => sum + item.bytes, 0))}
          {" · "}{standalone === "dev" ? (ko ? "로컬" : "Local") + " " + catalog.revision.slice(0, 7) : catalog.build}
        </span>}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {checkedAt && !offline && !newBuild && <span className="text-xs tabular-nums text-muted-foreground">
          {ko ? "확인 " : "Checked "}{checkedAt.toLocaleTimeString(locale, { hour12: false })}
        </span>}
        {!initial && <Button size="sm" variant="outline" onClick={() => void refresh(true)}><RefreshCw />{ko ? "최신 확인" : "Check for updates"}</Button>}
        {standalone && <a className={buttonVariants({ size: "sm", variant: "ghost" })} href={ko ? "./" : "?lang=en"}>
          {ko ? "검수실로 돌아가기" : "Back to studio"}
        </a>}
      </div>
    </header>
    {offline && <p role="alert" className="text-sm text-destructive">{ko ? "최신 목록을 가져오지 못했어요. 자동으로 다시 시도합니다." : "Catalog unavailable. Retrying automatically."}</p>}
    {newBuild && <div role="status" className="flex flex-wrap items-center gap-2 rounded-card border border-border p-3 text-sm">
      {ko ? "새 버전이 배포됐어요. 렌더 결과와 AI 초안을 저장한 후 새로고침하세요." : "New version available. Save renders and drafts before reloading."}
      <Button size="sm" disabled={busy} onClick={() => window.location.reload()}>{ko ? "새 버전 열기" : "Reload"}</Button>
    </div>}
  </>;
  return <section className="mx-auto min-w-0 max-w-[1480px] bg-background text-foreground">
    {catalog ? <Gallery {...props} catalog={catalog} busy={busy} onBusy={setBusy}>{heading}</Gallery> :
      <div className="space-y-4 p-3 sm:p-5">{heading}
        {!offline && <p role="status">{ko ? "에셋을 불러오는 중…" : "Loading assets…"}</p>}
      </div>}
  </section>;
}

function Gallery({ catalog, locale, standalone, bridge, busy, onBusy, children, active = true }: Props & {
  catalog: Catalog; busy: boolean; onBusy: (value: boolean) => void; children: ReactNode;
}) {
  const ko = locale === "ko";
  const [recording, setRecording] = useState<Profile>();
  const profile = recording?.revision === catalog.revision ? recording : undefined;
  const [category, setGroup] = useState<Group>("all");
  const group = category === "measured" && !profile ? "all" : category;
  const [query, setQuery] = useState("");
  const [sort, setOrder] = useState("name");
  const order = !profile && (sort === "draws" || sort === "rendered") ? "name" : sort;
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState(() => new Set<string>());
  const [opened, setOpened] = useState<string>();
  const dock = useRef<HTMLDivElement>(null);
  const activeCard = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const panelId = useId();
  const title = (id: Group) => groups[id][ko ? 0 : 1];
  const term = query.trim().normalize().toLowerCase();
  const scenes = useMemo(() => gameScenes(catalog.regions, locale), [catalog, locale]);
  const sceneMode = group === "scenes";
  const models = useMemo(() => catalog.entries.filter(item => matches(item, group, profile) &&
    [item.ko, item.en, item.path].some(value => value.normalize().toLowerCase().includes(term)))
    .sort((a, b) => {
      if (order === "size" || order === "triangles") {
        const key = order === "size" ? "bytes" : "triangles";
        return b[key] - a[key];
      }
      if (profile && (order === "rendered" || order === "draws")) {
        const key = order === "rendered" ? "triangles" : "calls";
        return (profile.models.get(b.path)?.[key] ?? -1) - (profile.models.get(a.path)?.[key] ?? -1);
      }
      return a[locale].localeCompare(b[locale], locale);
    }), [catalog, group, locale, order, profile, term]);
  const sceneList = scenes.filter(item => (item.key + " " + item.label).toLowerCase().includes(term));
  const results = sceneMode ? sceneList : models;
  const count = results.length;
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const index = Math.min(page, pages - 1);
  const start = index * PAGE;
  const visible = useMemo(() => models.slice(start, start + PAGE), [models, start]);
  const images = useThumbnails(visible);
  const selected = catalog.entries.filter(item => chosen.has(item.path));
  const allChosen = models.length > 0 && models.every(item => chosen.has(item.path));
  const selection = catalog.entries.find(item => item.path === opened) ?? scenes.find(item => item.key === opened);
  const position = results.findIndex(item => item === selection);

  function previewProps(key: string) {
    const active = opened === key;
    return {
      ref: active ? activeCard : undefined,
      "aria-expanded": active,
      "aria-controls": active ? panelId : undefined,
      "aria-haspopup": "dialog" as const,
      onClick: () => setOpened(key),
    };
  }

  function move(delta: number) {
    const next = position + delta;
    const item = results[next];
    if (!item) return;
    setOpened("key" in item ? item.key : item.path);
    setPage(Math.floor(next / PAGE));
  }

  function navigate(event: KeyboardEvent) {
    if (!selection || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
      event.nativeEvent.isComposing || !(event.target instanceof HTMLElement) ||
      event.target.closest("input, textarea, select, [contenteditable], [role=menu], [role=slider], [role=listbox]")) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  function close() {
    const target = activeCard.current ?? search.current;
    setOpened(undefined);
    requestAnimationFrame(() => { if (target?.isConnected) target.focus(); });
  }

  function toggle(items: LibraryModel[], add: boolean) {
    setChosen(previous => {
      const next = new Set(previous);
      for (const item of items) { if (add) next.add(item.path); else next.delete(item.path); }
      return next;
    });
  }

  return <div className={styles.workspace} data-inspecting={Boolean(active && selection)} onKeyDownCapture={navigate}>
    <div className="min-w-0 space-y-4 p-3 sm:p-5">
      {children}
      <PerformanceImport locale={locale} catalog={catalog} profile={profile} onChange={next => {
        setRecording(next);
        setOpened(undefined);
        setGroup(next?.models.size ? "measured" : "all");
        setOrder(next?.models.size ? "rendered" : "name");
        setPage(0);
        setQuery("");
      }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={ko ? "분류" : "Category"} className="flex flex-wrap gap-1">
          {(Object.keys(groups) as Group[]).filter(id => id !== "measured" || profile).map(id => <Button key={id} size="sm" aria-pressed={id === group}
            variant={id === group ? "default" : "ghost"} onClick={() => { setGroup(id); setPage(0); setQuery(""); }}>
            {id === "scenes" && <MapIcon />}{title(id)} <span className="tabular-nums opacity-80">
              {id === "scenes" ? scenes.length : catalog.entries.filter(item => matches(item, id, profile)).length}
            </span>
          </Button>)}
        </div>
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input ref={search} type="search" value={query} className="h-8 pl-8 text-sm sm:w-56" aria-label={ko ? "에셋 검색" : "Search assets"}
              placeholder={ko ? "이름 또는 파일명 검색" : "Name or filename"}
              onChange={event => { setQuery(event.target.value); setPage(0); }} />
          </label>
          {!sceneMode && <ChoiceField inline label={ko ? "정렬" : "Sort by"} value={order} className="[&>label]:sr-only"
            onChange={value => { setOrder(value); setPage(0); }} options={[
              { value: "name", label: ko ? "이름순" : "Name" },
              { value: "triangles", label: ko ? "원본 삼각형 순" : "Source triangles" },
              { value: "size", label: ko ? "용량 큰 순" : "Size" },
              ...(profile ? [
                { value: "rendered", label: ko ? "실측 삼각형 순" : "Recorded triangles" },
                { value: "draws", label: ko ? "실측 드로우콜 순" : "Recorded draw calls" },
              ] : []),
            ]} />}
        </div>
      </div>
      {group === "large" && <p className="text-xs text-muted-foreground">
        {ko ? "다운로드할 GLB의 크기입니다. 렌더링 부하는 게임에서 측정한 기록으로 확인하세요." : "GLB download size. Open a recording to compare rendering work."}
      </p>}
      {sceneMode && <p className="text-sm text-muted-foreground">{ko ? "게임 코드로 구성한 장면입니다. 하나씩 열어 현재 화면을 PNG로 저장할 수 있어요." :
        "Scenes built by game code. Open one to save its current view as a PNG."}</p>}
      <div hidden={sceneMode && !busy}>
        <LibraryBatch locale={locale} selected={selected} bridge={bridge} staticOnly={standalone === "static"} onBusy={onBusy}>
          <label className="flex h-8 cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" checked={allChosen} disabled={!models.length || busy}
              onChange={event => toggle(models, event.target.checked)} />
            {ko ? "검색 결과 전체 선택" : "Select all matches"} ({models.length})
          </label>
          {!!selected.length && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setChosen(new Set())}>
            {ko ? "선택 초기화" : "Clear selection"}
          </Button>}
        </LibraryBatch>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs tabular-nums text-muted-foreground">
          {count ? (start + 1) + "–" + Math.min(start + PAGE, count) + " / " + count : ko ? "검색 결과가 없습니다." : "No matches."}
        </p>
        {pages > 1 && <div className="flex items-center gap-2 text-xs tabular-nums">
          <Button size="icon-sm" variant="outline" disabled={!index} aria-label={ko ? "이전 페이지" : "Previous page"} onClick={() => setPage(index - 1)}><ChevronLeft /></Button>
          {index + 1} / {pages}
          <Button size="icon-sm" variant="outline" disabled={index + 1 === pages} aria-label={ko ? "다음 페이지" : "Next page"} onClick={() => setPage(index + 1)}><ChevronRight /></Button>
        </div>}
      </div>
      {sceneMode ? <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2">
        {sceneList.slice(start, start + PAGE).map(item => <Button key={item.key} variant="outline" className="h-auto justify-start py-4 text-left whitespace-normal"
          {...previewProps(item.key)}>{item.asset.kind === "region" ? <MapIcon /> : <Box />}{item.label}</Button>)}
      </div> : <ul className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] sm:gap-3">
        {visible.map(item => {
          const image = images[item.revision] ?? (item.poster && resource(item.poster));
          const checked = chosen.has(item.path);
          return <li key={item.path} className="relative min-w-0 rounded-card border border-border bg-card hover:border-foreground/50 has-[:checked]:border-foreground has-[:checked]:ring-1 has-[button[aria-expanded=true]]:outline-2 has-[button[aria-expanded=true]]:outline-foreground">
            <Button variant="ghost" className="group block h-auto w-full rounded-card border-0 p-0 text-left font-normal whitespace-normal text-foreground"
              type="button" {...previewProps(item.path)} aria-label={item[locale] + (ko ? " 열기" : " · Open")}>
              <span className="relative grid aspect-[4/3] place-items-center rounded-t-card bg-[#eef0f3]">
                {image ? <picture className="absolute inset-0"><img src={image} alt="" className="size-full object-contain" /></picture> :
                  <Box className="size-8 text-neutral-400" />}
                <Focus className="absolute right-2 bottom-2 size-4 text-neutral-700 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-expanded:opacity-100" />
              </span>
              <span className="block space-y-1 px-2.5 py-2.5">
                <strong className="block truncate text-sm font-medium">{item[locale]}</strong>
                <span className="block truncate text-xs text-muted-foreground" title={item.path}>{item.id}.glb</span>
                <span className="flex flex-wrap items-center justify-between gap-1 pt-1 text-xs tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><Triangle className="size-3" /><span className="sr-only">{ko ? "삼각형" : "Triangles"}</span>{item.triangles.toLocaleString(locale)}</span>
                  {bytes(item.bytes)}
                </span>
                <MeasuredCard byCalls={order === "draws"} locale={locale} path={item.path} profile={profile} />
              </span>
            </Button>
            <label className="absolute top-0 left-0 grid size-10 cursor-pointer place-items-center">
              <input className="size-4 accent-black" type="checkbox" checked={checked} disabled={busy}
                aria-label={item[locale] + (ko ? " 선택" : " · Select")} onChange={event => toggle([item], event.target.checked)} />
            </label>
            {largeDownload(item) && <span className="pointer-events-none absolute top-2 right-2 rounded-control bg-foreground px-1.5 py-0.5 text-[11px] text-background">{title("large")}</span>}
          </li>;
        })}
      </ul>}
    </div>
    {active && selection && <div className={styles.dock} ref={dock}>
      <LibraryPreview profile={profile} catalog={catalog} locale={locale} bridge={bridge} staticOnly={standalone === "static"}
        selection={selection} panelId={panelId} dock={dock} activeCard={activeCard} position={position} count={count}
        onMove={move} onClose={close} />
    </div>}
  </div>;
}
