import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { isModelId, type ProviderInfo } from "../../src/widgets/piano-world/ui/asset-studio/ai-providers";
import { AI_BODY_LIMIT, modelingPrompt, parseAiPlan, propAiSchema, type PropAiRequest } from "../../src/widgets/piano-world/ui/asset-studio/prop-ai-plan";

const run = promisify(execFile);
const claudeArgs = [
  "--print", "--safe-mode", "--tools", "", "--strict-mcp-config", "--permission-mode", "dontAsk",
  "--no-session-persistence", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
];

export async function claudeModels(signal: AbortSignal): Promise<string[]> {
  try {
    // The initialize control response contains the CLI's model picker. No user turn is sent.
    const result = run("claude", claudeArgs, { cwd: tmpdir(), signal, timeout: 6000, maxBuffer: 2 * 1024 * 1024 });
    result.child.stdin?.on("error", () => {});
    result.child.stdin?.end(JSON.stringify({
      type: "control_request", request_id: "catalog", request: { subtype: "initialize" },
    }) + "\n");
    const { stdout } = await result;
    for (const line of stdout.trim().split("\n")) {
      const event = JSON.parse(line);
      if (event.type !== "control_response" || event.response?.request_id !== "catalog") continue;
      const entries = event.response.response?.models;
      if (!Array.isArray(entries)) return [];
      return [...new Set(entries.map((entry) => entry?.value).filter(isModelId))].filter((id) => id !== "default");
    }
  } catch { /* The CLI default still works when discovery is unavailable. */ }
  return [];
}

export async function cliStatus(cli: "codex" | "claude", signal: AbortSignal): Promise<ProviderInfo["status"]> {
  try {
    const args = cli === "codex" ? ["login", "status"] : ["auth", "status", "--json"];
    const { stdout } = await run(cli, args, { signal, timeout: 5000, maxBuffer: 16_384 });
    return cli === "claude" && !JSON.parse(stdout).loggedIn ? "signed-out" : "connected";
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" || (error as { killed?: boolean }).killed
      ? "unavailable" : "signed-out";
  }
}

export async function codexModels(signal: AbortSignal): Promise<string[]> {
  try {
    const { stdout } = await run("codex", ["debug", "models"], { signal, timeout: 6000, maxBuffer: 4 * 1024 * 1024 });
    const catalog: { models: { slug: string; visibility: string }[] } = JSON.parse(stdout);
    return catalog.models.filter((entry) => entry.visibility === "list" && isModelId(entry.slug))
      .map((entry) => entry.slug);
  } catch { return []; } // Older CLIs can still generate using their default model.
}

export async function claudeRecipe(dir: string, request: PropAiRequest, signal: AbortSignal) {
  const input = [{ type: "text", text: modelingPrompt(request) } as object];
  if (request.referenceJpeg) input.push({
    type: "image", source: { type: "base64", media_type: "image/jpeg", data: request.referenceJpeg },
  });
  const result = run("claude", [
    ...claudeArgs,
    "--json-schema", JSON.stringify(propAiSchema(request)), ...(request.model ? ["--model", request.model] : []),
  ], { cwd: dir, signal, killSignal: "SIGKILL", maxBuffer: AI_BODY_LIMIT * 32 });
  result.child.stdin?.on("error", () => {});
  result.child.stdin?.end(JSON.stringify({ type: "user", message: { role: "user", content: input } }) + "\n");
  const { stdout } = await result;
  const last = JSON.parse(stdout.trimEnd().split("\n").at(-1) || "null");
  if (last?.type !== "result" || last.is_error) return null;
  return parseAiPlan(last.structured_output ? JSON.stringify(last.structured_output) : last.result ?? "", request);
}
