import { randomUUID } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "vite";
import type { AiResult } from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-client";
import {
  AI_BODY_LIMIT, MAX_REFERENCE_CHARS, modelingPrompt, parseAiPlan, parseAiRequest, PROP_AI_SCHEMA, type PropAiRequest,
} from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-plan";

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

function codexStatus(signal: AbortSignal) {
  return new Promise<"connected" | "unavailable" | "signed-out">((resolve) => {
    execFile("codex", ["login", "status"], { signal, timeout: 5_000, maxBuffer: 8_192 }, (error) => {
      resolve(!error ? "connected" : error.code === "ENOENT" || error.killed ? "unavailable" : "signed-out");
    });
  });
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

function runCodex(dir: string, schema: string, output: string, input: string, signal: AbortSignal, image?: string) {
  return new Promise<boolean>((resolve) => {
    const process = spawn("codex", [
      "--ask-for-approval", "never", "--disable", "shell_tool", "--disable", "unified_exec", "--disable", "plugins",
      "-c", 'web_search="disabled"', "exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check",
      "--ignore-user-config", "--output-schema", schema, "--output-last-message", output, ...(image ? ["--image", image] : []), "-",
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
  const connection = await codexStatus(runSignal);
  if (connection !== "connected" || runSignal.aborted) {
    return { ok: false, reason: connection === "signed-out" ? "signed-out" : "failed" };
  }

  const dir = await mkdtemp(join(tmpdir(), "kordi-prop-"));
  try {
    const schema = join(dir, "plan.schema.json");
    const output = join(dir, "result.json");
    await writeFile(schema, JSON.stringify(PROP_AI_SCHEMA));
    const image = request.referenceJpeg ? join(dir, "reference.jpg") : undefined;
    if (image && request.referenceJpeg) await writeFile(image, Buffer.from(request.referenceJpeg, "base64"));
    const completed = await runCodex(dir, schema, output, modelingPrompt(request), runSignal, image);
    if (!completed) return { ok: false, reason: deadline.aborted ? "timed-out" : "failed" };
    const size = await stat(output).then((info) => info.size, () => 0);
    const recipe = size > 0 && size <= AI_BODY_LIMIT ? parseAiPlan(await readFile(output, "utf8")) : null;
    return recipe ? { ok: true, recipe } : { ok: false, reason: "invalid-result" };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Only the localhost studio dev server can launch the locally authenticated CLI. */
export function propAiPlugin(): Plugin {
  let running = false;
  return {
    name: "kordi-local-prop-ai",
    apply: "serve",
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
        if (path === `${PREFIX}status` && request.method === "GET") {
          return json(response, 200, { status: await codexStatus(controller.signal) });
        }
        if (path !== `${PREFIX}props` || request.method !== "POST") return json(response, 404, { reason: "failed" });
        if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] ?? "")) {
          return json(response, 415, { reason: "failed" });
        }
        if (running) return json(response, 409, { reason: "busy" });
        running = true;
        try {
          const body = await readRequest(request);
          if (!body || controller.signal.aborted) return json(response, 400, { reason: "failed" });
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
