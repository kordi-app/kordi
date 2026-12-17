import type { Camera, InstancedMesh, WebGLRenderer } from "three";
import { modelSource } from "@/shared/lib/model-source";
import type { RegionId } from "../../engine/regions";
import type { FrameWork } from "./frame-metrics";

type Draws = { calls: number; triangles: number };
export type AssetDraws = {
  path: string;
  screen: Draws;
  shadow: Draws;
  secondary: Draws;
  peakInstances: number;
  high: number;
  low: number;
};

// Keep integer totals. All averages include frames where the model was absent.
export type AssetReport = Draws & {
  kind: "kordi-assets";
  version: 1;
  region: RegionId;
  quality: string;
  frames: number;
  elapsedMs: number;
  cpuMs: number;
  recentGpuMs: number | null;
  players: number;
  dpr: number;
  assets: AssetDraws[];
};

const draws = () => ({ calls: 0, triangles: 0 });
const newAsset = (path: string): AssetDraws => ({
  path, screen: draws(), shadow: draws(), secondary: draws(), peakInstances: 0, high: 0, low: 0,
});

/** Instrument just the requested frames. Renderer counters already account for
 * draw ranges, material groups, instancing, culling and skipped mirror passes. */
export class AssetCapture {
  recording = false;
  report: AssetReport | null = null;
  private started = 0;
  private sample?: AssetReport;
  private readonly assets = new Map<string, AssetDraws>();
  private readonly seen = new Set<number>();
  private readonly instances = new Map<AssetDraws, number>();
  private restore?: () => void;

  start() {
    this.cancel();
    this.report = null;
    this.recording = true;
  }

  cancel() {
    this.restore?.();
    this.restore = undefined;
    this.recording = false;
    this.sample = undefined;
    this.assets.clear();
    this.seen.clear();
    this.instances.clear();
  }

  begin(gl: WebGLRenderer, camera: Camera, now: number, region: RegionId, quality: string) {
    if (!this.recording) return;
    // A skipped after-effect must never leave nested wrappers on the renderer.
    if (this.restore) return this.cancel();
    if (!this.sample) {
      this.started = now;
      this.sample = {
        kind: "kordi-assets", version: 1, region, quality, frames: 0, elapsedMs: 0,
        cpuMs: 0, recentGpuMs: null, players: 0, dpr: 1, ...draws(), assets: [],
      };
    }
    if (region !== this.sample.region || quality !== this.sample.quality) return this.cancel();
    // Stop on the next animation tick to include the last measured interval.
    if (now - this.started >= 3000 && this.sample.frames) {
      this.sample.elapsedMs = now - this.started;
      this.sample.assets = [...this.assets.values()];
      this.report = this.sample;
      return this.cancel();
    }

    const previous = gl.renderBufferDirect;
    const counter = gl.info.render;
    const track: typeof previous = (view, scene, geometry, material, object, group) => {
      const calls = counter.calls;
      const triangles = counter.triangles;
      previous.call(gl, view, scene, geometry, material, object, group);
      if (counter.calls === calls) return;
      const source = modelSource(geometry);
      if (!source) return;
      let asset = this.assets.get(source.path);
      if (!asset) {
        asset = newAsset(source.path);
        this.assets.set(source.path, asset);
      }
      // WebGLShadowMap passes a null scene. Other cameras include water and salon mirrors.
      const pass = scene === null ? asset.shadow : view === camera ? asset.screen : asset.secondary;
      pass.calls += counter.calls - calls;
      pass.triangles += counter.triangles - triangles;
      if (pass !== asset.screen || this.seen.has(object.id)) return;
      this.seen.add(object.id);
      const mesh = object as InstancedMesh;
      const count = mesh.isInstancedMesh ? mesh.count : 1;
      this.instances.set(asset, (this.instances.get(asset) ?? 0) + count);
      if (source.lod) asset[source.lod] += count;
    };
    gl.renderBufferDirect = track;
    this.restore = () => {
      if (gl.renderBufferDirect === track) gl.renderBufferDirect = previous;
    };
  }

  end(work: FrameWork, recentGpuMs: number | null) {
    if (!this.restore) return;
    this.restore();
    this.restore = undefined;
    const sample = this.sample;
    if (!sample) return;
    sample.frames++;
    sample.calls += work.calls;
    sample.triangles += work.triangles;
    sample.cpuMs += work.cpuMs;
    sample.recentGpuMs = recentGpuMs;
    sample.players = Math.max(sample.players, work.players);
    sample.dpr = work.dpr;
    for (const [asset, count] of this.instances) asset.peakInstances = Math.max(asset.peakInstances, count);
    this.instances.clear();
    this.seen.clear();
  }
}
