"use client";

import { createContext, useContext, type ReactNode } from "react";

type WorldModelSource = (file: string) => string | undefined;
const WorldModels = createContext<WorldModelSource | null>(null);

export function WorldModelUrls({ source, children }: { source: WorldModelSource; children: ReactNode }) {
  return <WorldModels.Provider value={source}>{children}</WorldModels.Provider>;
}

/** The game serves public files at the root; the standalone studio supplies its built URLs. */
export function useWorldModelUrl(file: string) {
  return useContext(WorldModels)?.(file) ?? `/world/models/${file}`;
}
