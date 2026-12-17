import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

test("the deployed studio can preflight the paired AI routes", async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    mode: "admin-bridge",
    logLevel: "silent",
    server: { port: 0, hmr: false },
  });
  t.after(() => server.close());
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const origin = "https://kordi-admin.vercel.app";
  for (const [route, method] of [["status", "GET"], ["props", "POST"], ["render", "POST"]]) {
    const url = `${base}/__studio/ai/${route}`;
    const response = await fetch(url, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": method,
        "Access-Control-Request-Headers": "authorization,content-type",
        "Access-Control-Request-Private-Network": "true",
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    assert.ok(response.headers.get("access-control-allow-methods").split(/,\s*/).includes(method));
    const allowed = response.headers.get("access-control-allow-headers").toLowerCase().split(/,\s*/);
    assert.ok(allowed.includes("authorization") && allowed.includes("content-type"));
    assert.equal(response.headers.get("access-control-allow-private-network"), "true");
    const unpaired = await fetch(url, { method, headers: { Origin: origin } });
    assert.equal(unpaired.status, 403);
  }
});

test("Meshy polls the created task and retrieves a standalone GLB without forwarding the API key", async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false },
  });
  t.after(() => server.close());
  const { meshyGlb } = await server.ssrLoadModule("/meshy.ts");
  const { triangleGlb } = await server.ssrLoadModule("/e2e/triangle-glb.ts");
  const bytes = triangleGlb();
  const key = process.env.MESHY_API_KEY;
  process.env.MESHY_API_KEY = "test-key";
  t.after(() => {
    if (key === undefined) delete process.env.MESHY_API_KEY;
    else process.env.MESHY_API_KEY = key;
  });
  const asset = "https://assets.meshy.ai/test/model.glb";
  const calls = [];
  const schemaUrl = "https://docs.meshy.ai/api/v2/openapi.json";
  let publishedModels = ["future-mesh"];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push(String(url));
    if (url === schemaUrl) {
      return Response.json({
        paths: { "/v2/text-to-3d": { post: { requestBody: { content: { "application/json": {
          schema: { $ref: "#/components/schemas/TextTo3D" }, examples: { oneCall: { value: { texture_model: "future-texture" } } },
        } } } } } },
        components: { schemas: { TextTo3D: { properties: {
          ai_model: { enum: publishedModels }, texture_model: { enum: ["future-texture"] },
        } } } },
      });
    }
    if (init.method === "POST") {
      assert.equal(init.headers.Authorization, "Bearer test-key");
      assert.equal(JSON.parse(init.body).ai_model, "future-mesh");
      assert.equal(JSON.parse(init.body).texture_model, "future-texture");
      return Response.json({ id: "fixture", status: "PENDING" }, { headers: { "Retry-After": "1" } });
    }
    if (String(url) === asset) {
      assert.equal(new Headers(init.headers).has("authorization"), false);
      return new Response(bytes);
    }
    assert.equal(init.headers.Authorization, "Bearer test-key");
    return Response.json({ status: "SUCCEEDED", output: { model_urls: { glb: asset } } });
  });
  assert.deepEqual(await meshyGlb({ prompt: "small bell", model: "future-mesh" }, AbortSignal.timeout(5000)), bytes);
  assert.deepEqual(calls, [schemaUrl, "https://api.meshy.ai/openapi/v2/text-to-3d", "https://api.meshy.ai/openapi/v2/tasks/fixture", asset]);
  publishedModels = ["replacement-mesh"];
  await assert.rejects(meshyGlb({ prompt: "small bell", model: "future-mesh" }, AbortSignal.timeout(5000)), { reason: "unknown-model" });
  assert.equal(calls.at(-1), schemaUrl);
});

test("local renders reject foreign origins, invalid settings and invalid or oversized inputs before Blender", async (t) => {
  const server = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    logLevel: "silent", server: { port: 0, hmr: false },
  });
  t.after(() => server.close());
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const render = origin + "/__studio/ai/render?light=studio&background=floor&pitch=10&yaw=15";
  const headers = { Origin: origin, "Content-Type": "model/gltf-binary" };
  const body = Buffer.from("invalid");
  const request = { method: "POST", headers, body };
  assert.equal((await fetch(render, { ...request, headers: { ...headers, Origin: "https://example.com" } })).status, 403);
  assert.equal((await fetch(render, { ...request, headers: { ...headers, "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await fetch(render.replace("studio&", "other&"), request)).status, 400);
  assert.equal((await fetch(render, request)).status, 400);
  assert.equal((await fetch(render, { ...request, body: Buffer.alloc(24 * 1024 * 1024 + 1) })).status, 413);
});
