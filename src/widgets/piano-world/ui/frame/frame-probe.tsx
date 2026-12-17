import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import type { Vector3, WebGLRenderer } from "three";
import type { RegionId } from "../../engine/regions";
import type { FrameMetrics, FrameWork } from "./frame-metrics";
import { quality } from "../quality";
import { gpuTimer } from "./gpu-timer";

function accumulatePasses(info: WebGLRenderer["info"]) {
  const auto = info.autoReset;
  info.autoReset = false;
  return () => { info.autoReset = auto; };
}

/** Bracket all world updates and passes. Three normally resets the counters
 * on each render, losing the water mirror drawn before the main camera. */
export function FrameProbe({ metrics, region, position, players, open }: {
  metrics: FrameMetrics;
  region: RegionId;
  position: Vector3;
  players: number;
  open: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const timer = useRef<ReturnType<typeof gpuTimer>>(null);
  const started = useRef<number | null>(null);
  const work = useRef<FrameWork>({ cpuMs: 0, triangles: 0, calls: 0, players, dpr: 1, x: 0, y: 0, z: 0, yaw: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const gpu = gpuTimer(gl.getContext());
    timer.current = gpu;
    metrics.setGpu(!!gpu, null);
    return () => {
      metrics.assets.cancel();
      gpu?.dispose();
      timer.current = null;
      metrics.setGpu(false, null);
    };
  }, [gl, metrics, open]);

  useLayoutEffect(() => {
    const restore = accumulatePasses(gl.info);
    const pause = () => {
      started.current = null;
      timer.current?.dispose();
      metrics.assets.cancel();
      metrics.pause();
    };
    document.addEventListener("visibilitychange", pause);
    gl.domElement.addEventListener("webglcontextlost", pause);
    const remove = addAfterEffect((timestamp) => {
      // This callback is global to Fiber. Only finish frames we started.
      if (started.current === null) return;
      timer.current?.end();
      const sample = work.current;
      sample.cpuMs = performance.now() - started.current;
      started.current = null;
      sample.calls = gl.info.render.calls;
      sample.triangles = gl.info.render.triangles;
      sample.dpr = gl.getPixelRatio();
      sample.x = position.x;
      sample.y = position.y;
      sample.z = position.z;
      const view = camera.matrixWorld.elements;
      sample.yaw = Math.atan2(view[8], view[10]) * 180 / Math.PI;
      metrics.frame(timestamp, region, quality.tier, sample);
    });
    return () => {
      remove();
      restore();
      document.removeEventListener("visibilitychange", pause);
      gl.domElement.removeEventListener("webglcontextlost", pause);
      pause();
    };
  }, [camera, gl, metrics, position, region]);

  useFrame(() => {
    gl.info.reset();
    if (document.hidden) return;
    const now = performance.now();
    started.current = now;
    work.current.players = players;
    if (metrics.assets.recording) metrics.assets.begin(gl, camera, now, region, quality.tier);
    if (timer.current) metrics.setGpu(true, timer.current.begin(now));
  }, -100);
  return null;
}
