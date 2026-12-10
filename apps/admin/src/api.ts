import type { ApiSchema } from "@/shared/api";

export type Dashboard = ApiSchema<"Dashboard">;
export type VisitSummary = ApiSchema<"VisitSummary">;
export type ActivityPage = ApiSchema<"ActivityPage">;
export type Overview = ApiSchema<"Overview">;
export type PlayerDetail = ApiSchema<"PlayerDetail">;
export type PlayerPage = ApiSchema<"PlayerSearch">;
export type PlayerOrder = "RECENT" | "OLDEST";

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
  olderVisits: (before: string, signal: AbortSignal) => read<VisitSummary[]>(`guest-visits?before=${encodeURIComponent(before)}`, signal),
  activity: (id: string, after: string, signal: AbortSignal) => read<ActivityPage>(`guest-visits/${encodeURIComponent(id)}?after=${encodeURIComponent(after)}`, signal),
  dashboard: (signal: AbortSignal) => read<Dashboard>("dashboard", signal),
  players: (name: string, order: PlayerOrder, cursor: string | null, signal: AbortSignal) => {
    const params = new URLSearchParams({ order });
    if (name) params.set("name", name);
    if (cursor) params.set("cursor", cursor);
    return read<PlayerPage>(`players?${params}`, signal);
  },
  player: (id: string, signal: AbortSignal) =>
    read<PlayerDetail>(`players/${encodeURIComponent(id)}`, signal),
};
