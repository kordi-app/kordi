import { describe, expect, it } from "vitest";
import { WAYPOINT_MESHES } from "../waypoint-decor";
import { characterModels, creatureModels, libraryKey, modelGroup, PORTALS, PROP_IDS, worldFolderFor, worldFolders, worldModels } from "./world-library";

describe("studio library taxonomy", () => {
  it("provides exactly one shortcut for every standalone model and drawn portal", () => {
    const regional = worldFolders.flatMap((folder) => {
      const { props, portals } = worldModels(folder);
      expect([...props, ...portals].every((item) => worldFolderFor(item) === folder)).toBe(true);
      return [...props, ...portals];
    });
    const items = [...characterModels, ...creatureModels, ...regional];
    const keys = items.map(libraryKey);
    expect(keys.toSorted()).toEqual([
      "character", "pet", ...PROP_IDS.map((id) => `prop:${id}`), ...PORTALS.map(({ id }) => `portal:${id}`),
    ].toSorted());
  });

  it("lists all authored landmarks in their own regions and the new Neon props together", () => {
    const placements = {
      Cloud_Chimes: "clouds", Night_Orrery: "night", Ruins_Wingstone: "ruins", Dream_Coral: "whale",
      Cave_Geode: "cave", Comb_Relief: "musicbox", Hall_Milepost: "hall",
    } as const;
    for (const id of WAYPOINT_MESHES) {
      expect(worldFolderFor({ kind: "prop", id })).toBe(placements[id]);
    }
    expect(worldModels("neon").props).toEqual(expect.arrayContaining([
      { kind: "prop", id: "neonAlley" },
      { kind: "prop", id: "neonSequencer" },
      { kind: "prop", id: "neonMural" },
    ]));
  });

  it("separates creatures and NPCs from props and full maps", () => {
    expect(modelGroup({ kind: "prop", id: "teacher" })).toBe("characters");
    expect(modelGroup({ kind: "prop", id: "dragon" })).toBe("creatures");
    expect(modelGroup({ kind: "fish", id: "stingray" })).toBe("creatures");
    expect(modelGroup({ kind: "region", id: "hall" })).toBeNull();
    expect(worldFolderFor({ kind: "prop", id: "tower" })).toBe("hall");
  });
});
