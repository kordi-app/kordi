import { setTimeout as delay } from "node:timers/promises";
import type { PropAiRequest } from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-plan";
import { isModelId } from "../../src/widgets/piano-world/ui/asset-studio/ai-providers";
import { inspectGlb, MAX_GLB_BYTES } from "./inspect-glb";

const API = "https://api.meshy.ai/openapi/v2";

export class MeshyError extends Error {
  constructor(readonly reason: string, readonly status: number) { super(reason); }
}

type MeshyCatalog = { models: string[]; textureModel: string };
let lastCatalog: MeshyCatalog | undefined;

export async function meshyCatalog(signal: AbortSignal): Promise<MeshyCatalog> {
  try {
    const response = await fetch("https://docs.meshy.ai/api/v2/openapi.json", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    });
    if (!response.ok) throw new Error("Meshy schema unavailable");
    const spec = await response.json();
    const json = spec.paths["/v2/text-to-3d"].post.requestBody.content["application/json"];
    const schema = json.schema.$ref ? spec.components.schemas[json.schema.$ref.split("/").at(-1)] : json.schema;
    const geometry = schema.properties.ai_model;
    const texture = schema.properties.texture_model;
    const models: string[] = geometry.enum.filter(isModelId);
    // Textured tasks require an explicit texture engine. Follow Meshy's own one-call example.
    const textureModel = texture.default ?? json.examples?.oneCall?.value?.texture_model;
    if (!models.length || !isModelId(textureModel) || !texture.enum.includes(textureModel)) {
      throw new Error("Incomplete Meshy model catalog");
    }
    lastCatalog = { models, textureModel };
    return lastCatalog;
  } catch {
    signal.throwIfAborted();
    if (lastCatalog) return lastCatalog;
    throw new MeshyError("meshy-catalog", 503);
  }
}

async function taskResponse(response: Response) {
  if (response.status === 401 || response.status === 403) throw new MeshyError("meshy-key", 401);
  if (response.status === 402 || response.status === 429) throw new MeshyError("meshy-quota", 429);
  if (!response.ok) throw new MeshyError("meshy-failed", 502);
  return response.json();
}

export async function meshyGlb(request: PropAiRequest, signal: AbortSignal) {
  const key = process.env.MESHY_API_KEY?.trim();
  if (!key) throw new MeshyError("meshy-key", 401);
  const catalog = await meshyCatalog(signal);
  if (request.model && !catalog.models.includes(request.model)) throw new MeshyError("unknown-model", 400);
  const auth = { Authorization: `Bearer ${key}` };
  let response = await fetch(API + "/text-to-3d", {
    method: "POST", signal, redirect: "error", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: request.prompt, ai_model: request.model, target_formats: ["glb"],
      should_remesh: true, target_polycount: 8000, should_texture: true, texture_model: catalog.textureModel,
      texture_image_url: request.referenceJpeg ? `data:image/jpeg;base64,${request.referenceJpeg}` : undefined,
    }),
  });
  let task = await taskResponse(response);
  if (typeof task.id !== "string" || !/^[\w-]+$/.test(task.id)) throw new MeshyError("meshy-failed", 502);
  const taskUrl = API + "/tasks/" + task.id;
  while (task.status === "PENDING" || task.status === "IN_PROGRESS") {
    const seconds = Number(response.headers.get("retry-after")) || 5;
    await delay(Math.min(60, Math.max(1, seconds)) * 1000, undefined, { signal });
    response = await fetch(taskUrl, { headers: auth, signal, redirect: "error" });
    task = await taskResponse(response);
  }
  if (task.status !== "SUCCEEDED" || typeof task.output?.model_urls?.glb !== "string") throw new MeshyError("meshy-failed", 502);
  const url = new URL(task.output.model_urls.glb);
  if (url.origin !== "https://assets.meshy.ai") throw new MeshyError("invalid-result", 502);
  const file = await fetch(url, { signal, redirect: "error" });
  if (!file.ok || !file.body) throw new MeshyError("meshy-failed", 502);
  const reader = file.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_GLB_BYTES) throw new MeshyError("model-too-large", 413);
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = Buffer.concat(chunks, length);
  try { inspectGlb(bytes); } catch { throw new MeshyError("invalid-result", 502); }
  return bytes;
}
