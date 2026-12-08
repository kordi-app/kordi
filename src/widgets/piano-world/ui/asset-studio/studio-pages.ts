import type { LibraryItem, ModelGroup } from "./world-library";

export type StudioInspectPage = ModelGroup | "maps";
export type StudioCreationPage = "ai" | "builder" | "preset";
export type StudioPage = StudioInspectPage | StudioCreationPage;

export function isCreationPage(page: StudioPage): page is StudioCreationPage {
  return page === "ai" || page === "builder" || page === "preset";
}

const DEFAULT_INSPECTION: Record<StudioInspectPage, LibraryItem> = {
  characters: { kind: "character" },
  creatures: { kind: "pet" },
  maps: { kind: "region", id: "hall" },
  props: { kind: "prop", id: "tower" },
};

export function defaultInspection(page: StudioInspectPage) {
  return DEFAULT_INSPECTION[page];
}

export function parseStudioWorkshop(workshop: string | null): StudioCreationPage | null {
  switch (workshop) {
    case "ai": return "ai";
    case "prop": return "builder";
    case "lamp": return "preset";
    default: return null;
  }
}
