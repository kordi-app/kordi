import { afterEach, expect, it, vi } from "vitest";
import { triangleGlb } from "./e2e/triangle-glb";
import { meshyConcepts, meshyGlb } from "./meshy";

const signal = new AbortController().signal;
const modelUrl = "https://assets.meshy.ai/test/lamp.glb";
const api = "https://api.meshy.ai/openapi/v2";
const catalog = { paths: { "/v2/text-to-3d": { post: { requestBody: { content: { "application/json": {
  schema: { properties: { ai_model: { enum: ["latest"] }, texture_model: { default: "meshy-7", enum: ["meshy-7"] } } },
} } } } } } };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("submits two distinct image jobs and keeps a completed design if the other fails", async () => {
  vi.stubEnv("MESHY_API_KEY", "fixture");
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ id: "design-a", status: "SUCCEEDED", output: { image_urls: ["https://assets.meshy.ai/a.png"] } }))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  const options = await meshyConcepts("책상 램프", signal);
  expect(options.map(o => o.taskId)).toEqual(["design-a"]);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([api + "/text-to-image", api + "/text-to-image"]);
  const prompts = fetch.mock.calls.map(([, init]) => JSON.parse(init.body).prompt);
  expect(prompts.every(p => p.includes("책상 램프"))).toBe(true);
  expect(new Set(prompts).size).toBe(2);
});

it("sends the chosen design or the uploaded photo as geometry input and keeps legacy text requests working", async () => {
  vi.stubEnv("MESHY_API_KEY", "fixture");
  const submissions: { url: string; payload: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.includes("openapi.json")) return Response.json(catalog);
    if (url === modelUrl) return new Response(new Uint8Array(triangleGlb()));
    submissions.push({ url, payload: JSON.parse(String(init?.body)) });
    return Response.json({ id: "model", status: "SUCCEEDED", output: { model_urls: { glb: modelUrl } } });
  });
  const prompt = "책상 램프";
  expect(await meshyGlb({ prompt, shapeInput: { taskId: "design-b" } }, signal)).toEqual(triangleGlb());
  await meshyGlb({ prompt, shapeInput: "photo", referenceJpeg: "/9j/AAAA" }, signal);
  await meshyGlb({ prompt, referenceJpeg: "/9j/AAAA" }, signal);
  expect(submissions.map(s => s.url)).toEqual([api + "/image-to-3d", api + "/image-to-3d", api + "/text-to-3d"]);
  expect(submissions[0].payload).toMatchObject({ input_task_id: "design-b", enable_pbr: true });
  expect(submissions[1].payload).toMatchObject({ image_url: "data:image/jpeg;base64,/9j/AAAA" });
  expect(submissions[1].payload).not.toHaveProperty("texture_image_url");
  expect(submissions[2].payload).toMatchObject({ prompt, texture_image_url: "data:image/jpeg;base64,/9j/AAAA" });
});
