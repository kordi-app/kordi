import { describe, expect, it } from "vitest";
import { AQUARIUM_SWIM_BOUNDS, aquariumSwimPath, sampleAquariumSwim, type SwimPose } from "./aquarium-swim";

const pose = (): SwimPose => ({ x: 0, y: 0, z: 0, yaw: null, pitch: 0, roll: 0 });

describe("aquarium swimming", () => {
  it("keeps every sized specimen inside the glass throughout its route", () => {
    for (const [fish, size] of [
      ["minnow", { x: .42, y: .10, z: .06 }],
      ["stingray", { x: .89, y: .13, z: .70 }],
      ["seahorse", { x: .17, y: .47, z: .10 }],
    ] as const) {
      const route = aquariumSwimPath(fish, size);
      const p = pose();
      const horizontal = Math.hypot(size.x, size.z) / 2;
      for (let second = 0; second < 200; second += .11) {
        sampleAquariumSwim(route, second, p);
        expect(Math.abs(p.x) + horizontal).toBeLessThan(AQUARIUM_SWIM_BOUNDS.x);
        expect(Math.abs(p.z) + horizontal).toBeLessThan(AQUARIUM_SWIM_BOUNDS.z);
        expect(p.y - size.y / 2).toBeGreaterThan(AQUARIUM_SWIM_BOUNDS.floor);
        expect(p.y + size.y / 2).toBeLessThan(AQUARIUM_SWIM_BOUNDS.surface);
      }
    }
  });

  it("varies the speed, depth, and paths between species", () => {
    const dimension = { x: .55, y: .18, z: .10 };
    const current = pose(), later = pose(), neighbour = pose();
    const route = aquariumSwimPath("minnow", dimension);
    sampleAquariumSwim(route, 1, current);
    sampleAquariumSwim(route, 2, later);
    sampleAquariumSwim(aquariumSwimPath("clownfish", dimension), 2, neighbour);
    expect(current.y).not.toBeCloseTo(later.y, 2);
    expect(later).not.toEqual(neighbour);
  });
});
