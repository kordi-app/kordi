import { describe, expect, it } from "vitest";
import { groundAt } from "./physics";
import { PORTAL_RADIUS, REGIONS, REGION_IDS, arrivalPoint } from "./regions";
import { TERRAINS } from "./terrains";

describe("regions are described by data", () => {
  it.each(REGION_IDS)("%s: a region without a keyboard has terrain to stand on and a way in", (id) => {
    const region = REGIONS[id];
    if (region.floor === undefined) return;
    expect(region.terrain && TERRAINS[region.terrain]).toBeTruthy();
    expect(region.entry).toBeDefined();
  });

  it.each(REGION_IDS)("%s: a direct link puts you on solid ground", (id) => {
    const region = REGIONS[id];
    const at = arrivalPoint(id, null);
    const ground = groundAt(region, at.x, at.z, at.y ?? 0);
    expect(ground.height).toBeGreaterThanOrEqual(0);
  });
});

describe("course portals", () => {
  it.each([["night", "clouds"], ["ruins", "night"], ["lagoon","ruins"], ["clockwork","lagoon"], ["symphony","clockwork"]] as const)(
    "returns from %s to the summit of %s without stepping into its gate",
    (later, earlier) => {
      const region = REGIONS[earlier];
      const course = region.course!;
      const at = arrivalPoint(earlier, later);
      const exit = region.portals.find((p) => p.to === later)!;
      expect(at.y).toBe(course.platforms[course.goalIndex].y);
      expect(groundAt(region, at.x, at.z, at.y!).platform).toBe(course.goalIndex);
      expect(Math.hypot(exit.x - at.x, exit.z - at.z)).toBeGreaterThan(PORTAL_RADIUS);
      expect(arrivalPoint(later, earlier)).toEqual(REGIONS[later].course!.start);
      expect(arrivalPoint(earlier, null)).toEqual(course.start);
    },
  );
});
