import { afterEach, describe, expect, it, vi } from "vitest";
import { storageKey } from "@/shared/lib/storage";
import { readRegionLink, resolveRegionLink } from "./use-region-travel";

afterEach(() => vi.unstubAllGlobals());

function openLink(region: string, saved?: unknown, guestCloudsBest?: number) {
  vi.stubGlobal("window", {
    location: { search: `?region=${region}` },
    history: { state: { [storageKey("world.course-visit")]: saved } },
    localStorage: {
      getItem: (key: string) => key === storageKey("world.course-best.clouds") && guestCloudsBest ? String(guestCloudsBest) : null,
    },
  });
  return readRegionLink();
}

describe("course links and reloading a portal arrival", () => {
  it("restores the matched region and its portal source without a course record", () => {
    const entry = { region: "night", from: "ruins" };
    const link = openLink("night", entry);
    expect(resolveRegionLink(link, null)).toEqual(entry);
    expect(resolveRegionLink(link, [])).toEqual(entry);
    expect(resolveRegionLink(openLink("ruins", entry), null)).toEqual({ region: "clouds", from: null });
    expect(resolveRegionLink(openLink("night", { region: "night", from: "musicbox" }), null).region).toBe("clouds");
  });

  it("opens a fresh later-course link only as far as that player's earned progress", () => {
    expect(resolveRegionLink(openLink("ruins"), null).region).toBe("clouds");
    const guestClearedClouds = openLink("ruins", undefined, 12_000);
    expect(resolveRegionLink(guestClearedClouds, null).region).toBe("night");
    expect(resolveRegionLink(guestClearedClouds, []).region).toBe("clouds");
    expect(resolveRegionLink(openLink("ruins"), ["crown"]).region).toBe("night");
    expect(resolveRegionLink(openLink("ruins"), ["crown", "star-crown"]).region).toBe("ruins");
  });
});
