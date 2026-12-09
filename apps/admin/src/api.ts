import type { ApiSchema } from "@/shared/api";

export type Operator = ApiSchema<"Operator">;
export type PlayerDetail = ApiSchema<"PlayerDetail">;
export type SearchResult = ApiSchema<"PlayerSearch">;

export class AdminRequestError extends Error {
  constructor(readonly status: number) {
    super(`Admin API returned ${status}`);
  }
}

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, { signal, cache: "no-store" });
  if (!response.ok) throw new AdminRequestError(response.status);
  return response.json() as Promise<T>;
}

export const adminApi = {
  session: (signal: AbortSignal) => read<Operator>("session", signal),
  search: (name: string, signal: AbortSignal) =>
    read<SearchResult>(`players?${new URLSearchParams({ name })}`, signal),
  player: (id: string, signal: AbortSignal) =>
    read<PlayerDetail>(`players/${encodeURIComponent(id)}`, signal),
};
