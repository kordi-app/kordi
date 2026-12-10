import type { PropAiRequest } from "./prop-ai-plan";
import { parsePropRecipe, type PropRecipe } from "./prop-recipe";

export type AiConnection = "connected" | "offline" | "unavailable" | "signed-out";
export type AiFailure = "busy" | "timed-out" | "invalid-result" | "signed-out" | "failed";
export type AiResult = { ok: true; recipe: PropRecipe } | { ok: false; reason: AiFailure };
export type PropAiClient = {
  status: (signal: AbortSignal) => Promise<AiConnection>;
  generate: (request: PropAiRequest, signal: AbortSignal) => Promise<AiResult>;
};

export const localPropAiClient: PropAiClient = {
  async status(signal) {
    try {
      const response = await fetch("/__studio/ai/status", { signal, cache: "no-store" });
      if (!response.ok) return "offline";
      const { status } = await response.json();
      return status === "connected" || status === "unavailable" || status === "signed-out" ? status : "offline";
    } catch {
      return "offline";
    }
  },

  async generate(request, signal) {
    const response = await fetch("/__studio/ai/props", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, lathe: true }),
      signal,
    });
    const raw = await response.json();
    if (!response.ok) {
      const reason = raw?.reason;
      return { ok: false, reason: reason === "busy" || reason === "timed-out"
        || reason === "invalid-result" || reason === "signed-out" ? reason : "failed" };
    }
    const recipe = parsePropRecipe(JSON.stringify(raw.recipe ?? null));
    return recipe?.nodes.length ? { ok: true, recipe } : { ok: false, reason: "invalid-result" };
  },
};
