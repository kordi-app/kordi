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

async function runTask(endpoint: string, payload: Record<string, unknown>, signal: AbortSignal) {
  const key = process.env.MESHY_API_KEY?.trim();
  if (!key) throw new MeshyError("meshy-key", 401);
  const auth = { Authorization: `Bearer ${key}` };
  let response = await fetch(API + endpoint, {
    method: "POST", signal, redirect: "error", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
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
  if (task.status !== "SUCCEEDED") throw new MeshyError("meshy-failed", 502);
  return task;
}

function assetUrl(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("https://assets.meshy.ai/")) throw new MeshyError("invalid-result", 502);
  return value;
}

export async function meshyConcepts(prompt: string, signal: AbortSignal) {
  const directions = [
    { label: "간결한 실루엣", direction: "Favor a compact, grounded silhouette with a clearly readable main volume." },
    { label: "열린 실루엣", direction: "Explore a distinct silhouette using negative space and a more articulated outline." },
  ];
  const results = await Promise.allSettled(directions.map(async ({ direction, label }) => {
    const task = await runTask("/text-to-image", {
      ai_model: "nano-banana-2", aspect_ratio: "1:1", background: "transparent",
      prompt: [prompt, "Single complete 3D prop concept, isolated, uncropped, three-quarter product view. Show the joints, openings and material boundaries. No labels or collage.",
        "Respect the requested object, proportions, materials and style first.", direction].join("\n"),
    }, signal);
    return { label, taskId: task.id as string, image: assetUrl(task.output?.image_urls?.[0]) };
  }));
  signal.throwIfAborted();
  const concepts = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  if (!concepts.length) {
    const failure = results.find(result => result.status === "rejected");
    throw failure?.reason ?? new MeshyError("meshy-failed", 502);
  }
  return concepts;
}

export async function meshyGlb(request: PropAiRequest, signal: AbortSignal) {
  const catalog = await meshyCatalog(signal);
  if (request.model && !catalog.models.includes(request.model)) throw new MeshyError("unknown-model", 400);
  const image = request.referenceJpeg ? `data:image/jpeg;base64,${request.referenceJpeg}` : undefined;
  const input = request.shapeInput === "photo" ? { image_url: image }
    : request.shapeInput ? { input_task_id: request.shapeInput.taskId }
    : { prompt: request.prompt, texture_image_url: image };
  const task = await runTask(request.shapeInput ? "/image-to-3d" : "/text-to-3d", {
    ...input, ...(request.shapeInput && catalog.textureModel === "meshy-7" && { enable_pbr: true }),
    ai_model: request.model, target_formats: ["glb"],
    should_remesh: true, target_polycount: 8000, should_texture: true, texture_model: catalog.textureModel,
  }, signal);
  const url = assetUrl(task.output?.model_urls?.glb);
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
