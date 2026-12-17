import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { inspectGlb, MAX_GLB_BYTES } from "./inspect-glb";

const worker = fileURLToPath(new URL("./render-studio.py", import.meta.url));
const run = promisify(execFile);

export function renderArguments(url: string) {
  const query = new URL(url, "http://localhost").searchParams;
  const preset = query.get("light");
  const background = query.get("background");
  const yaw = Number(query.get("yaw")), pitch = Number(query.get("pitch"));
  if (!preset || !["studio", "dusk", "night"].includes(preset) ||
      !background || !["floor", "transparent"].includes(background) ||
      !query.get("yaw") || !query.get("pitch") || !Number.isFinite(yaw) || !Number.isFinite(pitch) ||
      Math.abs(yaw) > 180 || pitch < -28 || pitch > 75) return null;
  return [preset, String(yaw), String(pitch), background];
}

/** Mounted behind the existing same-origin / paired admin checks. No request supplies a filesystem path. */
export function createRenderHandler() {
  let running = false;
  return async function render(request: IncomingMessage, response: ServerResponse, signal: AbortSignal) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    const fail = (status: number) => {
      request.resume();
      if (!response.destroyed) response.writeHead(status).end();
    };
    if (request.method !== "POST") return fail(405);
    if (request.headers["content-type"] !== "model/gltf-binary") return fail(415);
    const args = renderArguments(request.url!);
    if (!args) return fail(400);
    if (Number(request.headers["content-length"]) > MAX_GLB_BYTES) return fail(413);
    if (running) return fail(409);

    running = true;
    const timeout = AbortSignal.timeout(120_000);
    const abort = AbortSignal.any([signal, timeout]);
    let dir: string | undefined;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > MAX_GLB_BYTES) return fail(413);
        chunks.push(chunk);
      }
      const bytes = Buffer.concat(chunks, size);
      try { inspectGlb(bytes); } catch { return fail(400); }
      abort.throwIfAborted();
      dir = await mkdtemp(join(tmpdir(), "kordi-render-"));
      await writeFile(join(dir, "model.glb"), bytes, { mode: 0o600 });
      const blender = process.env.KORDI_BLENDER || (process.platform === "darwin"
        ? "/Applications/Blender.app/Contents/MacOS/Blender" : "blender");
      await run(blender, ["-b", "--factory-startup", "--disable-autoexec", "-t", "6",
        "--python-exit-code", "1", "--python", worker, "--", ...args],
      { cwd: dir, signal: abort, killSignal: "SIGKILL", maxBuffer: 4 * 1024 * 1024 });
      const png = await readFile(join(dir, "render.png"));
      if (!response.destroyed) response.writeHead(200, { "Content-Type": "image/png" }).end(png);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return fail(timeout.aborted ? 504 : code === "ENOENT" || code === "EACCES" ? 503 : 500);
    } finally {
      if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
      running = false;
    }
  };
}
