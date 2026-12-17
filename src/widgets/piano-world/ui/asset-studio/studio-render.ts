import type { View } from "./asset-stage";
import type { Light } from "./studio-lighting";
import { inspectGlb } from "./glb-validation.mjs";

export type RenderBridge = { url: string; code: string };

export async function loadStudioGlb(modelUrl: string, signal: AbortSignal, revision?: string) {
  const model = await fetch(modelUrl, { signal, cache: revision ? "default" : "no-store" });
  if (!model.ok) throw new Error("Model unavailable");
  const bytes = await model.arrayBuffer();
  inspectGlb(new Uint8Array(bytes));
  if (revision) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const id = Array.from(hash.slice(0, 8), byte => byte.toString(16).padStart(2, "0")).join("");
    if (id !== revision) throw new Error("Model changed");
  }
  return bytes;
}

export async function renderPng(modelUrl: string, bridge: RenderBridge | undefined, view: View,
  light: Light, transparent: boolean, signal: AbortSignal, revision?: string) {
  const bytes = await loadStudioGlb(modelUrl, signal, revision);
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
