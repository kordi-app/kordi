import { afterEach, expect, it, vi } from "vitest";
import { storageKey } from "@/shared/lib/storage";
import { FrameMetrics, type FrameWork } from "./frame-metrics";

const work: FrameWork = { calls: 126, triangles: 598310, cpuMs: 2.1, players: 2, dpr: 1.75, x: -2.5, y: 0, z: 3.6, yaw: 90 };
const tick = (metrics: FrameMetrics, now: number, sample = work) => metrics.frame(now, "hall", "high", sample);
afterEach(() => vi.unstubAllGlobals());

it("attributes a long frame to its own work and keeps the worst sample in a one-second burst", () => {
  const metrics = new FrameMetrics();
  tick(metrics, 0);
  metrics.setGpu(true, 5.2);
  tick(metrics, 16, { ...work, cpuMs: 48, x: 3 });
  metrics.setGpu(true, 1);
  tick(metrics, 66);
  tick(metrics, 106);
  expect(metrics.snapshot().spikes).toMatchObject([{ frameMs: 50, cpuMs: 48, x: 3, recentGpuMs: 5.2 }]);
  tick(metrics, 186);
  expect(metrics.snapshot().spikes).toMatchObject([{ frameMs: 80, cpuMs: 2.1, region: "hall" }]);
  expect(metrics.snapshot().peak).toBe(80);
});

it("averages alternating render passes and excludes paused time", () => {
  const metrics = new FrameMetrics();
  for (let i = 0; i < 141; i++) tick(metrics, i * 20, { ...work, calls: i % 2 ? 100 : 200 });
  const summary = metrics.snapshot();
  expect(summary.fps).toBe(50);
  expect(summary.calls).toBe(150);
  expect(summary.samples).toHaveLength(120);
  metrics.pause();
  tick(metrics, 60000);
  tick(metrics, 60016);
  expect(metrics.snapshot()).toMatchObject({ samples: [16], peak: 16, spikes: [] });
});

it("does not keep logging ordinary 30Hz intervals", () => {
  const metrics = new FrameMetrics();
  for (let i = 0; i < 160; i++) tick(metrics, i * 33);
  expect(metrics.snapshot().spikes.length).toBeLessThanOrEqual(1);
  expect(metrics.snapshot().fps).toBe(30);
});

it("bounds local history, coalesces writes, rejects malformed entries and persists reset", () => {
  let saved = "";
  const setItem = vi.fn((key: string, json: string) => {
    expect(key).toBe(storageKey("world.frame-spikes"));
    saved = json;
  });
  vi.stubGlobal("window", { localStorage: { setItem, getItem: () => saved } });
  const metrics = new FrameMetrics();
  for (let i = 0; i < 25; i++) {
    metrics.pause();
    tick(metrics, 0, { ...work, x: i });
    tick(metrics, 100);
  }
  expect(setItem).not.toHaveBeenCalled();
  metrics.flush();
  metrics.flush();
  expect(setItem).toHaveBeenCalledOnce();
  const records = JSON.parse(saved);
  expect(records).toHaveLength(20);
  expect(records[0].x).toBe(24);
  expect(records.at(-1).x).toBe(5);
  saved = JSON.stringify([null, { region: "hall" }, { ...records[1], name: "guest" }, records[0]]);
  const restored = new FrameMetrics();
  restored.restore();
  expect(restored.snapshot().spikes).toEqual([records[0]]);
  restored.clear();
  expect(JSON.parse(saved)).toEqual([]);
});
