import { popSteps, type PopRoadmapStore } from "@kordi/practice/pop-roadmap";

const key = (step: string) => "kordi:pop-roadmap:v1:" + step;

// Separate keys make completions from different tabs additive.
export const deviceRoadmapStore: PopRoadmapStore = {
  async read() { return popSteps.filter(step => localStorage.getItem(key(step)) === "1"); },
  async complete(step) { localStorage.setItem(key(step), "1"); },
};
