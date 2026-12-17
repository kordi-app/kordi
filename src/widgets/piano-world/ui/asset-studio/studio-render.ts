import type { View } from "./asset-stage";
import type { Light } from "./studio-lighting";
import { inspectGlb } from "./glb-validation.mjs";

export type RenderBridge = { url: string; code: string };

export async function renderPng(modelUrl: string, bridge: RenderBridge | undefined, view: View,
  light: Light, transparent: boolean, signal: AbortSignal) {
  const model = await fetch(modelUrl, { signal, cache: "no-store" });
  if (!model.ok) throw new Error("Model unavailable");
  const bytes = await model.arrayBuffer();
  inspectGlb(new Uint8Array(bytes));
  const query = new URLSearchParams({ light, yaw: String(view.yaw), pitch: String(view.pitch),
    background: transparent ? "transparent" : "floor" });
  const headers = new Headers({ "Content-Type": "model/gltf-binary" });
  if (bridge) headers.set("Authorization", "Bearer " + bridge.code);
  const response = await fetch((bridge?.url ?? "/__studio/ai/") + "render?" + query, {
    headers, method: "POST", body: bytes, signal, redirect: "error", credentials: "omit",
  });
  if (!response.ok || response.headers.get("content-type") !== "image/png") throw new Error(String(response.status));
  return response.blob();
}
