import { useMemo } from "react";

/** Read matches in the render loop so a preference change also reaches mounted scenes. */
export function useWorldMotion() {
  return useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
}
