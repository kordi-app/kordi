"use client";

import { useEffect, useState } from "react";
import { Activity, Download, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RegionId } from "../../engine/regions";
import type { FrameMetrics } from "../frame/frame-metrics";
import { HUD_CARD, HUD_PRESSABLE } from "./surface";

type Snapshot = ReturnType<FrameMetrics["snapshot"]>;
type PanelProps = { region: RegionId; regions: Record<RegionId, string>; onClose: () => void };
const ms = (value: number) => value ? value.toFixed(1) + " ms" : "—";
const number = new Intl.NumberFormat("en-US");

function saveLog(name: string, data: unknown) {
  const file = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "kordi-" + name + "-" + Date.now() + ".json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Fixed scale. A transient stall stays visible as a bar even if the
 * surrounding frames are fast. Values over 64 ms reach the top. */
function FrameGraph({ samples }: { samples: number[] }) {
  let regular = "", slow = "";
  samples.forEach((dt, index) => {
    const x = (120 - samples.length + index) * 2 + 1;
    const bar = `M${x} 36V${36 - Math.min(36, Math.round(dt * .5625))}`;
    if (dt >= 32) slow += bar;
    else regular += bar;
  });
  return (
    <svg aria-hidden viewBox="0 0 240 36" preserveAspectRatio="none" className="my-2 h-9 w-full rounded-sm bg-muted">
      <path d="M0 18H240" stroke="currentColor" strokeOpacity=".25" strokeDasharray="2 3" />
      <path d={regular} strokeWidth="1.6" stroke="currentColor" className="text-success" />
      <path d={slow} strokeWidth="1.6" stroke="currentColor" className="text-warning" />
    </svg>
  );
}

export function PerformanceView({ stats, region, regions, onClose, onClear, onCapture }: PanelProps & {
  stats: Snapshot;
  onClear: () => void;
  onCapture: () => void;
}) {
  const t = useTranslations("worldPerformance");
  const { spikes } = stats;
  const rows = [
    ["CPU", ms(stats.cpuMs), t("cpu")],
    ["GPU", !stats.gpuSupported ? t("unsupported") : stats.gpuMs === null ? "—" : ms(stats.gpuMs), t("gpu")],
    [t("triangles"), number.format(stats.triangles)],
    [t("calls"), number.format(stats.calls)],
    [t("players"), String(stats.players)],
    ["DPR", String(stats.dpr)],
  ];
  return (
    <aside data-world-performance="" aria-label={t("title")}
      className={`${HUD_CARD} absolute top-[calc(4rem+env(safe-area-inset-top))] right-[calc(4rem+env(safe-area-inset-right))] z-20 max-h-[calc(100%-5rem-env(safe-area-inset-top))] w-[17rem] max-w-[calc(100%-2rem)] touch-pan-y overflow-y-auto overscroll-contain p-3 text-xs text-foreground tabular-nums max-sm:right-[calc(.75rem+env(safe-area-inset-right))]`}>
      <header className="flex items-center gap-2">
        <Activity aria-hidden size={15} />
        <h2 className="font-semibold">{t("title")}</h2>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{regions[region]}</span>
        <button type="button" aria-label={t("close")} aria-keyshortcuts="F3" onClick={onClose}
          className={`${HUD_PRESSABLE} -mr-1 flex h-7 items-center gap-1 rounded-md px-1 text-muted-foreground`}>
          <kbd className="font-mono text-[11px]">F3</kbd><X size={15} aria-hidden />
        </button>
      </header>
      <div className="mt-1 flex items-end justify-between">
        <div><b className="text-3xl font-semibold tracking-tight">{stats.fps || "—"}</b> FPS</div>
        <div className="text-right">
          <div>{t("frame")} <b className="font-medium">{ms(stats.frameMs)}</b></div>
          <div className="text-muted-foreground">{t("peak")} {ms(stats.peak)}</div>
        </div>
      </div>
      <FrameGraph samples={stats.samples} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {rows.map(([label, value, hint]) => (
          <div key={label} title={hint} className="flex items-baseline justify-between">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border pt-2">
        <button type="button" disabled={stats.recording} onClick={onCapture}
          className={`${HUD_PRESSABLE} flex-1 rounded-md border border-border px-2 py-2 font-medium disabled:opacity-60`}>
          {stats.recording ? t("recording") : t("capture")}
        </button>
        {stats.report && <button type="button" onClick={() => saveLog("assets-" + stats.report?.region, stats.report)}
          className={`${HUD_PRESSABLE} flex items-center gap-1 rounded-md px-2 py-2 font-medium`}>
          <Download size={14} aria-hidden />{t("assets")}
        </button>}
        <p role="status" className="w-full text-muted-foreground">{stats.report
          ? t("captured", { region: regions[stats.report.region], count: stats.report.assets.length })
          : t("assetHint")}</p>
      </div>
      <details className="mt-3 border-t border-border pt-1">
        <summary className={`${HUD_PRESSABLE} cursor-pointer rounded-md py-2 font-medium`}>
          {t("history")} ({spikes.length})
          {spikes.length > 0 && <span className="float-right text-warning">{ms(spikes[0].frameMs)}</span>}
        </summary>
        <p className="my-1 text-muted-foreground">{spikes.length ? t("note") : t("empty")}</p>
        <ol className="max-h-36 overflow-y-auto overscroll-contain">
          {spikes.map((item) => (
            <li key={item.at} className="border-b border-border py-2">
              <div className="flex gap-2">
                <time>{new Date(item.at).toTimeString().slice(0, 8)}</time>
                <span className="min-w-0 flex-1 truncate">{regions[item.region]}</span>
                <b>{ms(item.frameMs)}</b>
              </div>
              <div className="mt-1 text-muted-foreground">
                {t("position")} {item.x}, {item.y}, {item.z} · {t("direction")} {item.yaw}°<br />
                CPU {ms(item.cpuMs)} · {t("players")} {item.players} · DPR {item.dpr}<br />
                {t("triangles")} {number.format(item.triangles)} · {t("calls")} {number.format(item.calls)}
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-2 flex items-center justify-between">
          <button type="button" onClick={onClear} className={`${HUD_PRESSABLE} rounded-md px-2 py-2`}>{t("reset")}</button>
          <button type="button" disabled={!spikes.length} onClick={() => saveLog("frames", { version: 1, spikes })}
            className={`${HUD_PRESSABLE} flex items-center gap-1 rounded-md border border-border px-2 py-2 font-medium disabled:opacity-50`}>
            <Download size={14} aria-hidden />{t("export")}
          </button>
        </div>
      </details>
    </aside>
  );
}

export function PerformancePanel({ metrics, ...props }: PanelProps & { metrics: FrameMetrics }) {
  const [stats, setStats] = useState(() => metrics.snapshot());
  useEffect(() => {
    const id = window.setInterval(() => setStats(metrics.snapshot()), 250);
    return () => window.clearInterval(id);
  }, [metrics]);
  return <PerformanceView {...props} stats={stats}
    onCapture={() => { metrics.assets.start(); setStats(metrics.snapshot()); }}
    onClear={() => { metrics.clear(); setStats(metrics.snapshot()); }} />;
}
