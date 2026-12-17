import { createRenderHandler } from "./render-server";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "vite";
import type { AiResult } from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-client";
import {
  AI_BODY_LIMIT, MAX_REFERENCE_CHARS, modelingPrompt, parseAiPlan, parseAiRequest, propAiSchema, type PropAiRequest,
} from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-plan";

import { claudeModels, claudeRecipe, cliStatus, codexModels } from "./ai-cli";
import { meshyCatalog, meshyConcepts, MeshyError, meshyGlb } from "./meshy";
import type { ProviderInfo } from "../../src/widgets/piano-world/ui/asset-studio/ai-providers";

const PREFIX = "/__studio/ai/";
const REQUEST_LIMIT = AI_BODY_LIMIT + MAX_REFERENCE_CHARS;
const JOB_TIMEOUT = 120_000;
const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/;

function json(response: ServerResponse, code: number, payload: unknown) {
  if (!response.destroyed && !response.writableEnded) {
    response.writeHead(code, {
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    });
    response.end(JSON.stringify(payload));
  }
}

function localRequest(request: IncomingMessage) {
  const { host = "", origin } = request.headers;
  if (!LOCAL_HOST.test(host) || request.headers["sec-fetch-site"] === "cross-site") return false;
  return request.method === "POST" ? origin === `http://${host}` : !origin || origin === `http://${host}`;
}

async function providers(signal: AbortSignal): Promise<ProviderInfo[]> {
  const meshyEnabled = Boolean(process.env.MESHY_API_KEY?.trim());
  const [codex, claude, codexList, claudeList, mesh] = await Promise.all([
    cliStatus("codex", signal), cliStatus("claude", signal), codexModels(signal), claudeModels(signal),
    meshyEnabled ? meshyCatalog(signal).catch(() => null) : null,
  ]);
  return [
    { id: "codex", status: codex, models: codexList },
    { id: "claude", status: claude, models: claudeList },
    { id: "meshy", status: meshyEnabled ? "connected" : "unavailable", models: mesh?.models ?? [], imageTo3D: true },
  ];
}

function readRequest(request: IncomingMessage): Promise<PropAiRequest | null> {
  return new Promise((resolve) => {
    if (Number(request.headers["content-length"]) > REQUEST_LIMIT) {
      request.resume();
      resolve(null);
      return;
    }
    const buffers: Buffer[] = [];
    let length = 0;
    request.on("data", (chunk: Buffer) => {
      length += chunk.length;
      if (length <= REQUEST_LIMIT) buffers.push(chunk);
      else {
        buffers.length = 0;
        resolve(null);
      }
    });
    request.once("end", () => {
      if (length > REQUEST_LIMIT) return resolve(null);
      try { resolve(parseAiRequest(JSON.parse(Buffer.concat(buffers).toString("utf8")))); }
      catch { resolve(null); }
    });
    request.once("close", () => resolve(null));
    request.once("error", () => resolve(null));
  });
}

function runCodex(dir: string, schema: string, output: string, input: string, signal: AbortSignal, model?: string, image?: string) {
  return new Promise<boolean>((resolve) => {
    const process = spawn("codex", [
      "--ask-for-approval", "never", "--disable", "shell_tool", "--disable", "unified_exec", "--disable", "plugins",
      "-c", 'web_search="disabled"', "exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check",
      "--ignore-user-config", ...(model ? ["--model", model] : []), "--output-schema", schema, "--output-last-message", output, ...(image ? ["--image", image] : []), "-",
    ], { cwd: dir, stdio: ["pipe", "ignore", "ignore"], signal, killSignal: "SIGKILL" });
    let succeeded = true;
    process.on("error", () => { succeeded = false; });
    process.once("close", (code) => resolve(succeeded && code === 0 && !signal.aborted));
    process.stdin.on("error", () => {});
    process.stdin.end(input);
  });
}

async function generate(request: PropAiRequest, signal: AbortSignal): Promise<AiResult> {
  const deadline = AbortSignal.timeout(JOB_TIMEOUT);
  const runSignal = AbortSignal.any([signal, deadline]);
  const cli = request.provider === "claude" ? "claude" : "codex";
  const connection = await cliStatus(cli, runSignal);
  if (connection !== "connected" || runSignal.aborted) {
    return { ok: false, reason: connection === "signed-out" ? "signed-out" : "failed" };
  }

  const dir = await mkdtemp(join(tmpdir(), "kordi-prop-"));
  try {
    if (cli === "claude") {
      const recipe = await claudeRecipe(dir, request, runSignal);
      return recipe ? { ok: true, recipe } : { ok: false, reason: "invalid-result" };
    }
    const schema = join(dir, "plan.schema.json");
    const output = join(dir, "result.json");
    await writeFile(schema, JSON.stringify(propAiSchema(request)));
    const image = request.referenceJpeg ? join(dir, "reference.jpg") : undefined;
    if (image && request.referenceJpeg) await writeFile(image, Buffer.from(request.referenceJpeg, "base64"));
    const completed = await runCodex(dir, schema, output, modelingPrompt(request), runSignal, request.model, image);
    if (!completed) return { ok: false, reason: deadline.aborted ? "timed-out" : "failed" };
    const size = await stat(output).then((info) => info.size, () => 0);
    const recipe = size > 0 && size <= AI_BODY_LIMIT ? parseAiPlan(await readFile(output, "utf8"), request) : null;
    return recipe ? { ok: true, recipe } : { ok: false, reason: "invalid-result" };
  } catch {
    return { ok: false, reason: deadline.aborted ? "timed-out" : "failed" };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Only the localhost studio dev server can launch the locally authenticated CLI. */
export function propAiPlugin(): Plugin {
  const render = createRenderHandler();
  let running = false;
  return {
    name: "kordi-local-prop-ai",
    apply: "serve",
    config(_config, { mode }) {
      // Vite handles preflights before plugin middleware. The bridge owns CORS on its AI routes.
      if (mode === "admin-bridge") return { server: { cors: false } };
    },
    configureServer(server) {
      const pairingKey = server.config.mode === "admin-bridge" ? randomUUID() : undefined;
      if (pairingKey) server.config.logger.info(`Kordi 검사소 연결 코드: ${pairingKey}`);
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split("?", 1)[0];
        if (!path?.startsWith(PREFIX)) return next();
        const origin = request.headers.origin;
        const admin = origin === "https://kordi-admin.vercel.app" || origin === "http://localhost:3011";
        if (admin && pairingKey && LOCAL_HOST.test(request.headers.host ?? "")) {
          response.setHeader("Access-Control-Allow-Origin", origin);
          response.setHeader("Vary", "Origin");
          if (request.method === "OPTIONS") {
            response.setHeader("Access-Control-Allow-Methods", "GET, POST");
            response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
            response.setHeader("Access-Control-Allow-Private-Network", "true");
            response.writeHead(204).end();
            return;
          }
          if (request.headers.authorization !== `Bearer ${pairingKey}`) return json(response, 403, { reason: "failed" });
        } else if (!localRequest(request)) return json(response, 403, { reason: "failed" });
        const controller = new AbortController();
        response.once("close", () => controller.abort());
        if (path === `${PREFIX}render`) return render(request, response, controller.signal);
        if (path === `${PREFIX}status` && request.method === "GET") {
          if (pairingKey && request.url?.includes("?providers=1")) {
            const options = await providers(controller.signal);
            return json(response, 200, { status: options[0].status, providers: options });
          }
          return json(response, 200, { status: await cliStatus("codex", controller.signal) });
        }
        const concepts = path === `${PREFIX}concepts`;
        if ((!concepts && path !== `${PREFIX}props`) || request.method !== "POST") return json(response, 404, { reason: "failed" });
        if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] ?? "")) {
          return json(response, 415, { reason: "failed" });
        }
        if (running) return json(response, 409, { reason: "busy" });
        running = true;
        try {
          const body = await readRequest(request);
          if (!body || controller.signal.aborted) return json(response, 400, { reason: "failed" });
          if (concepts && (body.provider !== "meshy" || body.referenceJpeg || body.shapeInput)) return json(response, 400, { reason: "failed" });
          if (body.model || (body.provider && body.provider !== "codex")) {
            if (!pairingKey) return json(response, 403, { reason: "failed" });
            if (body.model && body.provider !== "meshy") {
              const models = await (body.provider === "claude" ? claudeModels : codexModels)(controller.signal);
              if (!models.includes(body.model)) return json(response, 400, { reason: "unknown-model" });
            }
          }
          if (body.provider === "meshy") {
            const deadline = AbortSignal.timeout(15 * 60_000);
            try {
              const signal = AbortSignal.any([controller.signal, deadline]);
              if (concepts) return json(response, 200, { concepts: await meshyConcepts(body.prompt, signal) });
              const glb = await meshyGlb(body, signal);
              if (!response.destroyed) response.writeHead(200, { "Content-Type": "model/gltf-binary", "Cache-Control": "no-store" }).end(glb);
            } catch (error) {
              if (error instanceof MeshyError) return json(response, error.status, { reason: error.reason });
              return json(response, deadline.aborted ? 504 : 502, { reason: deadline.aborted ? "timed-out" : "meshy-failed" });
            }
            return;
          }
          const result = await generate(body, controller.signal);
          const code = result.ok ? 200 : result.reason === "signed-out" ? 401 : result.reason === "timed-out" ? 504 : 502;
          return json(response, code, result);
        } catch {
          return json(response, 502, { reason: "failed" });
        } finally {
          running = false;
        }
      });
    },
  };
}
