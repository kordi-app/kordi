export const AI_PROVIDERS = ["codex", "claude", "meshy"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];
export type ProviderInfo = {
  id: AiProvider;
  status: "connected" | "unavailable" | "signed-out";
  models: string[];
  imageTo3D?: boolean;
};

export function isAiProvider(value: unknown): value is AiProvider {
  return AI_PROVIDERS.some((provider) => provider === value);
}

export function isModelId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9._:/@\[\]-]{0,255}$/i.test(value);
}
