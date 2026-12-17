import { describe, expect, it } from "vitest";
import { touchesFishingRock } from "./fishing-rocks";
import { HALL_CAST_LENGTH, hallFishingCastAt, hallFishingDefault, hallFishingApproachAt, hallFishingTargetAt, isFishingWater, streamFishingDefault, streamFishingTargetAt } from "./hall-shore";
import { streamSection } from "./island";
import { SEA, STREAM_ROCKS } from "./water";

const streamPoint = (z: number) => ({ x: streamSection(z).x, z });

describe("fishing targets", () => {
  it.each([
    [32, SEA.zMax - 2, 0, "front"],
    [32, SEA.zMin + 2, Math.PI, "north"],
    [SEA.halfX - 2, -25, Math.PI / 2, "north"],
    [-SEA.halfX + 2, 0, -Math.PI / 2, "front"],
    [SEA.halfX - SEA.radius + (SEA.radius - 2) / Math.SQRT2,
      SEA.zMax - SEA.radius + (SEA.radius - 2) / Math.SQRT2, Math.PI / 4, "front"],
    [-2.5, 51.8, 0, "front"],
    [16, -80, Math.PI, "north"],
  ] as const)("can open and aim from (%s, %s) even when walking across the shore or inland", (x, z, out, site) => {
    for (const turn of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const heading = out + turn;
      expect(hallFishingApproachAt(x, z, heading)?.site).toBe(site);
      const aim = hallFishingDefault(x, z, heading)!;
      const target = { x: aim.targetX, z: aim.targetZ };
      expect(hallFishingTargetAt(x, z, target)).toEqual(aim);
      expect(touchesFishingRock(target, .65)).toBe(false);
      expect((target.x - x) * Math.sin(out) + (target.z - z) * Math.cos(out)).toBeGreaterThan(0);
    }
  });

  it("preserves an angled seaward cast and rejects manual casts onto land", () => {
    const z = SEA.zMax - 2;
    const aimed = hallFishingCastAt(32, z, .35);
    expect(aimed).not.toBeNull();
    expect(hallFishingApproachAt(32, z, .35)).toEqual(aimed);
    expect(hallFishingCastAt(32, z, Math.PI)).toBeNull();
    expect(hallFishingApproachAt(32, SEA.zMax - HALL_CAST_LENGTH - .1, 0)).toBeNull();
    expect(hallFishingApproachAt(32, SEA.zMax + 1, 0)).toBeNull();
  });

  it.each([[-60, 45], [-24, 47], [15.1, 47], [11.5, -75], [-8.5, 46.5]])(
    "keeps the prompt available around rocks and planks at (%s, %s) through a full turn", (x, z) => {
      for (let i = 0; i < 16; i++) {
        const aim = hallFishingDefault(x, z, i * Math.PI / 8);
        expect(aim).not.toBeNull();
        const point = { x: aim!.targetX, z: aim!.targetZ };
        expect(hallFishingTargetAt(x, z, point)).toEqual(aim);
        expect(touchesFishingRock(point, .65)).toBe(false);
      }
    },
  );

  it("keeps the Piano Beach default off the submerged rock beneath the straight cast", () => {
    expect(touchesFishingRock({ x: -2.5, z: 56.4 }, 0)).toBe(true);
    const aim = hallFishingDefault(-2.5, 51.8, 0)!;
    const target = { x: aim.targetX, z: aim.targetZ };
    expect(touchesFishingRock(target, .65)).toBe(false);
    expect(hallFishingTargetAt(-2.5, 51.8, target)).toEqual(aim);
  });

  it("leaves room to nudge the front-pier target forward without hitting the reef", () => {
    const aim = hallFishingDefault(-2.5, 51.42, 0)!;
    const nudged = { x: aim.targetX, z: aim.targetZ + .7 };
    expect(touchesFishingRock(nudged, .35)).toBe(false);
    expect(hallFishingTargetAt(-2.5, 51.42, nudged)).not.toBeNull();
  });

  it("uses the angler's half of either side coast even when casting across the midpoint", () => {
    const mid = (SEA.zMin + SEA.zMax) / 2;
    for (const side of [-1, 1]) {
      const x = side * (SEA.halfX - 2);
      const waterX = side * (SEA.halfX + 3);
      expect(hallFishingTargetAt(x, mid - 1, { x: waterX, z: mid + 1 })?.site).toBe("north");
      expect(hallFishingTargetAt(x, mid, { x: waterX, z: mid - 1 })?.site).toBe("front");
    }
  });

  it("accepts a selected ocean point and rejects planks, land and out-of-range points", () => {
    const pick = (x: number, z: number) => hallFishingTargetAt(-2.5, 52, { x, z });
    expect(pick(1, 56)).toMatchObject({ site: "front", targetX: 1, targetZ: 56 });
    expect(pick(0, 51)).toBeNull();
    expect(pick(-2.5, 44)).toBeNull();
    expect(pick(1, 64)).toBeNull();
  });

  it("allows aiming upstream or downstream from the xylophone bridge", () => {
    for (const z of [-5, 5]) {
      const p = streamPoint(z);
      expect(streamFishingTargetAt(49, .5, 0, p)).toMatchObject({ site: "stream", targetX: p.x, targetZ: z });
    }
    expect(streamFishingDefault(49, .5, 0, 0)).toMatchObject({ targetX: 49, targetZ: 4.6 });
    expect(streamFishingDefault(48, .5, 0, Math.PI)).toMatchObject({ targetZ: -4.6 });
    expect(streamFishingDefault(49, .5, 0, Math.PI / 2)).toBeNull();
  });

  it("rejects the reef itself but still lets the player open fishing and aim beside it", () => {
    const core = { x: 15.1, z: 52.85 };
    expect(isFishingWater(false, core)).toBe(false);
    expect(hallFishingTargetAt(15.1, 48.25, core)).toBeNull();
    expect(hallFishingApproachAt(15.1, 48.25, 0)?.site).toBe("front");
    expect(hallFishingTargetAt(15.1, 48.25, { x: 12.5, z: 54.8 })?.site).toBe("front");
  });

  it("rejects splashes under the bridge, on banks and on the stream rocks", () => {
    expect(streamFishingTargetAt(49, .5, 0, streamPoint(1.5))).toBeNull();
    expect(streamFishingTargetAt(49, .5, 0, { x: 46, z: 4 })).toBeNull();
    const rock = STREAM_ROCKS.find(r => r.z === 9.5)!;
    const bankX = streamSection(8).x + streamSection(8).halfWidth + 1;
    expect(streamFishingTargetAt(bankX, 0, 8, rock)).toBeNull();
    expect(streamFishingTargetAt(bankX, 0, 8, streamPoint(11))).not.toBeNull();
    expect(streamFishingTargetAt(20, 0, 8, streamPoint(11))).toBeNull();
  });
});
