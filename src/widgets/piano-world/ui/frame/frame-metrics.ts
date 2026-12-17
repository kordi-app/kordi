import { AssetCapture } from "./asset-capture";
import { readStored, writeStored } from "@/shared/lib/storage";
import { isRegionId, type RegionId } from "../../engine/regions";

const HISTORY = 120;
const LIMIT = 20;
const STORAGE = "world.frame-spikes";
const tenth = (value: number) => Math.round(value * 10) / 10;

export type FrameWork = {
  cpuMs: number;
  triangles: number;
  calls: number;
  players: number;
  dpr: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
};

type Spike = FrameWork & {
  at: number;
  region: RegionId;
  quality: string;
  frameMs: number;
  /** Most recently completed asynchronous sample, possibly from an earlier frame. */
  recentGpuMs: number | null;
};

function validSpike(value: unknown): value is Spike {
  if (!value || typeof value !== "object") return false;
  const s = value as Spike;
  return isRegionId(s.region) && (s.recentGpuMs === null || Number.isFinite(s.recentGpuMs))
    && Object.keys(s).length === 14 && ["high", "low", "minimal"].includes(s.quality)
    && [s.at, s.frameMs, s.cpuMs, s.triangles, s.calls, s.players, s.dpr, s.x, s.y, s.z, s.yaw].every(Number.isFinite);
}

/** Count the work done between two animation ticks against that interval.
 * The next tick often renders a cheap frame after a long stall. */
export class FrameMetrics {
  private readonly intervals = new Float32Array(HISTORY);
  private readonly cpu = new Float32Array(HISTORY);
  private readonly calls = new Uint32Array(HISTORY);
  private readonly triangles = new Uint32Array(HISTORY);
  private readonly previous: FrameWork = { cpuMs: 0, calls: 0, triangles: 0, players: 1, dpr: 1, x: 0, y: 0, z: 0, yaw: 0 };
  private index = 0;
  private count = 0;
  private last = -1;
  private baseline = 0;
  private burst = -Infinity;
  private dirty = false;
  private spikes: Spike[] = [];
  private gpuSupported = false;
  private gpuMs: number | null = null;
  private previousGpu: number | null = null;
  readonly assets = new AssetCapture();
  peak = 0;

  setGpu(supported: boolean, ms: number | null) {
    this.gpuSupported = supported;
    this.gpuMs = ms;
  }

  restore() {
    const saved = readStored<unknown>(STORAGE, []);
    this.spikes = Array.isArray(saved) ? saved.slice(0, LIMIT).filter(validSpike) : [];
  }

  flush() {
    if (!this.dirty) return;
    writeStored(STORAGE, this.spikes);
    this.dirty = false;
  }

  clear() {
    this.spikes = [];
    this.pause();
    this.dirty = true;
    this.flush();
  }

  /** Don't count a background tab, unloaded scene or paused canvas as lag. */
  pause() {
    this.last = -1;
    this.count = this.index = this.baseline = this.peak = 0;
    this.burst = -Infinity;
    this.previousGpu = this.gpuMs = null;
  }

  frame(now: number, region: RegionId, quality: string, work: FrameWork) {
    if (this.assets.recording) this.assets.end(work, this.gpuMs);
    const dt = now - this.last;
    if (this.last >= 0 && dt > 0) {
      this.intervals[this.index] = dt;
      this.cpu[this.index] = this.previous.cpuMs;
      this.calls[this.index] = this.previous.calls;
      this.triangles[this.index] = this.previous.triangles;
      this.index = (this.index + 1) % HISTORY;
      this.count = Math.min(HISTORY, this.count + 1);
      this.peak = Math.max(dt, this.peak);
      // Catch a missed 60 Hz frame, without flooding the log on a 30 Hz display.
      if (dt >= Math.max(32, this.baseline * 1.6)) {
        const same = now - this.burst < 1000;
        if (!same || dt > this.spikes[0].frameMs) {
          const p = this.previous;
          const record = {
            at: Date.now(), region, quality, frameMs: tenth(dt), cpuMs: tenth(p.cpuMs),
            recentGpuMs: this.previousGpu === null ? null : tenth(this.previousGpu),
            calls: p.calls, triangles: p.triangles, players: p.players, dpr: p.dpr,
            x: tenth(p.x), y: tenth(p.y), z: tenth(p.z), yaw: tenth(p.yaw),
          };
          if (same) this.spikes[0] = record;
          else {
            this.burst = now;
            this.spikes.unshift(record);
            if (this.spikes.length > LIMIT) this.spikes.pop();
          }
          this.dirty = true;
        }
      }
      const normal = Math.min(dt, 50);
      this.baseline = this.baseline ? this.baseline * .95 + normal * .05 : normal;
    }
    this.previousGpu = this.gpuMs;
    Object.assign(this.previous, work);
    this.last = now;
  }

  /** Only the open HUD reads this, four times a second. */
  snapshot() {
    const samples = [];
    let elapsed = 0, frames = 0, cpu = 0, calls = 0, triangles = 0;
    for (let i = 0; i < this.count; i++) {
      const index = (this.index + HISTORY - 1 - i) % HISTORY;
      const dt = this.intervals[index];
      samples.push(dt);
      if (elapsed < 1000) {
        elapsed += dt;
        cpu += this.cpu[index];
        calls += this.calls[index];
        triangles += this.triangles[index];
        frames++;
      }
    }
    return {
      ...this.previous,
      cpuMs: frames ? cpu / frames : 0,
      calls: frames ? Math.round(calls / frames) : 0,
      triangles: frames ? Math.round(triangles / frames) : 0,
      samples: samples.reverse(), fps: elapsed ? Math.round(1000 * frames / elapsed) : 0,
      frameMs: frames ? elapsed / frames : 0, peak: this.peak, gpuMs: this.gpuMs, gpuSupported: this.gpuSupported,
      spikes: this.spikes.slice(),
      recording: this.assets.recording, report: this.assets.report,
    };
  }
}
