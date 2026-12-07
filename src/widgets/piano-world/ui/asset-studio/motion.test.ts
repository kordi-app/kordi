import { describe, expect, it } from "vitest";
import type { KordiMotion } from "@/entities/character/three";
import { RUN_SPEED, SPEED } from "../../engine/physics";
import { FRAME_COUNT, samplePose } from "./motion";

const pose = (): KordiMotion => ({ phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 });

describe("asset studio timeline", () => {
  it("scrubs the same running phase regardless of previous poses", () => {
    const motion = pose();
    samplePose("jump", 36, motion);
    samplePose("run", 12, motion);
    expect(motion).toMatchObject({ phase: Math.PI / 2, amount: RUN_SPEED / SPEED, land: 0, stretch: 0 });
    const fresh = pose();
    samplePose("run", 12, fresh);
    expect(motion).toEqual(fresh);
  });

  it("raises the character, squashes the landing and returns to neutral", () => {
    const motion = pose();
    expect(samplePose("jump", 0, motion)).toBe(0);
    expect(motion.stretch).toBe(1);
    expect(samplePose("jump", 17, motion)).toBeGreaterThan(1);
    expect(samplePose("jump", 36, motion)).toBe(0);
    expect(motion.land).toBeGreaterThan(0);
    expect(samplePose("jump", FRAME_COUNT - 1, motion)).toBe(0);
    expect(motion.land).toBeCloseTo(0);
  });
});
