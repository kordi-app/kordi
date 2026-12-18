import { afterEach, describe, expect, it, vi } from "vitest";
import { storageKey } from "@/shared/lib/storage";
import { portalEntry, readRegionLink, resolveRegionLink, stageEntry } from "./use-region-travel";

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

describe("hunting field access", () => {
  it.each(["meadow", "pasture", "hall", "yeoul"])("returns a fallen member from %s to the safe village entrance", region => {
    const link = openLink(region);
    expect(resolveRegionLink(link, [], true)).toEqual(portalEntry("meadow", "yeoul", []));
    expect(resolveRegionLink(link, [], false).region).toBe(region);
  });

  it.each(["meadow", "pasture"] as const)("saves the %s destination for a guest and admits a member without course rewards", region => {
    const link = openLink(region);
    expect(resolveRegionLink(link, null)).toEqual({ region: "yeoul", from: "meadow", loginTarget: region });
    expect(resolveRegionLink(link, [])).toEqual({ region, from: null });
    expect(portalEntry(region, "yeoul", [])).toEqual({ region: "yeoul", from: "meadow" });
    expect(resolveRegionLink(openLink("yeoul"), null)).toEqual({ region: "yeoul", from: null });
  });
});

describe("course links and reloading a portal arrival", () => {
  it("takes the waterfall entrance straight to the highest unlocked start", () => {
    expect(portalEntry("hall", "clouds", [])).toEqual({ region: "clouds", from: null });
    expect(portalEntry("hall", "clouds", ["crown"]).region).toBe("night");
    expect(portalEntry("hall", "clouds", ["crown", "star-crown"]).region).toBe("ruins");
    expect(portalEntry("hall", "clouds", ["flame-crown"]).region).toBe("lagoon");
    expect(portalEntry("hall", "clouds", ["tide-crown"]).region).toBe("clockwork");
    const final = portalEntry("hall", "clouds", ["chrono-crown", "maestro-crown"]);
    expect(final).toEqual({ region: "symphony", from: null });
    expect(openLink(final.region, final).visit).toEqual(final);
  });

  it("checks manual stage starts against this account and ignores guest progress", () => {
    openLink("night", undefined, 12_000);
    expect(stageEntry("clouds", [])).toEqual({ region: "clouds", from: null });
    expect(stageEntry("night", [])).toBeNull();
    expect(stageEntry("night", ["crown", "star-crown"])).toEqual({ region: "night", from: null });
    expect(stageEntry("ruins", ["crown", "moon-whale"])).toBeNull();
    expect(stageEntry("symphony", ["chrono-crown"])).toEqual({ region: "symphony", from: null });
  });

  it("leaves summit returns, direct links and the other cave alone", () => {
    expect(portalEntry("night", "clouds", ["chrono-crown"])).toEqual({ region: "clouds", from: "night" });
    expect(resolveRegionLink(openLink("clouds"), ["chrono-crown"]).region).toBe("clouds");
    expect(portalEntry("hall", "cave", ["chrono-crown"])).toEqual({ region: "cave", from: "hall" });
  });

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
