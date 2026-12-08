import { describe, expect, it } from "vitest";
import { defaultInspection, isCreationPage, parseStudioWorkshop } from "./studio-pages";
import { modelGroup } from "./world-library";

describe("studio navigation", () => {
  it("keeps supported workshop deep links and falls back to inspection otherwise", () => {
    expect(["ai", "prop", "lamp", "other", null].map(parseStudioWorkshop)).toEqual(["ai", "builder", "preset", null, null]);
  });

  it("uses a default asset belonging to each inspection menu", () => {
    for (const page of ["characters", "creatures", "maps", "props"] as const) {
      expect(isCreationPage(page)).toBe(false);
      expect(modelGroup(defaultInspection(page)) ?? "maps").toBe(page);
    }
  });
});
