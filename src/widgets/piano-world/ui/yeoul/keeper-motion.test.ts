import { describe, expect, it } from "vitest";
import { VILLAGERS } from "../../engine/interactables";
import { keeperPose, moveKeeper } from "./keeper-motion";

describe("Yeoul shopkeepers", () => {
  it("leaves passersby on the meadow road alone and greets visitors at each shop", () => {
    const lumi = keeperPose(), moa = keeperPose();
    const visit = (x: number, z: number) => {
      moveKeeper(lumi, "lumi", { x, z }, 0.34, null, false, 0.1);
      moveKeeper(moa, "apothecary", { x, z }, -0.57, null, false, 0.1);
    };
    visit(1, -4.5);
    expect(lumi.near).toBe(false);
    expect(moa.near).toBe(false);
    visit(-4.05, -3.28);
    expect(lumi.near).toBe(true);
    expect(moa.near).toBe(false);
    visit(4, -3);
    expect(lumi.near).toBe(false);
    expect(moa.near).toBe(true);
  });

  it("lets Lumi look up from the score, nod and go back to reading", () => {
    const pose = keeperPose();
    const { x, z } = VILLAGERS.lumi;
    const frame = (distance: number) => moveKeeper(pose, "lumi", { x, z: z + distance }, 0, null, false, 1 / 60);
    frame(5);
    expect(pose.pitch).toBeGreaterThan(0);
    for (let i = 0; i < 28; ++i) frame(2);
    const nod = pose.pitch;
    for (let i = 0; i < 90; ++i) frame(2);
    expect(nod).toBeGreaterThan(pose.pitch);
    expect(pose.pitch).toBeLessThan(0);
    expect(pose.turn).toBeCloseTo(0);
    for (let i = 0; i < 60; ++i) frame(6);
    expect(pose.pitch).toBeGreaterThan(0);
  });

  it("finishes Moa's wave even if the player runs by and avoids repeated greetings", () => {
    const pose = keeperPose();
    const step = (distance: number, frames: number, talking = false) => {
      const { x, z } = VILLAGERS.apothecary;
      const player = { x, z: z + distance };
      for (let i = 0; i < frames; ++i) moveKeeper(pose, "apothecary", player, 0, talking ? "apothecary" : null, false, 1 / 60);
    };
    step(3, 35);
    expect(pose.wave).toBeGreaterThan(0.6);
    step(5, 1);
    expect(pose.wave).toBeGreaterThan(0.6);
    step(2, 1, true);
    expect(pose.wave).toBeGreaterThan(0.6);
    step(4, 120);
    expect(pose.near).toBe(true);
    step(3, 35);
    expect(pose.wave).toBe(0);
    step(5, 60);
    step(3, 35);
    expect(pose.wave).toBeGreaterThan(0.6);
  });

  it("only acknowledges someone behind the counter when they speak", () => {
    const pose = keeperPose();
    const { x, z } = VILLAGERS.lumi;
    const player = { x, z: z - 2 };
    moveKeeper(pose, "lumi", player, 0, null, false, 0.1);
    expect(pose.near).toBe(false);
    for (let i = 0; i < 30; ++i) moveKeeper(pose, "lumi", player, 0, "lumi", false, 0.1);
    expect(pose.near).toBe(true);
    expect(Math.abs(pose.turn + pose.chest)).toBeCloseTo(1.1);
  });

  it.each(["lumi", "apothecary"] as const)("blinks and honors reduced motion for %s", (npc) => {
    const pose = keeperPose();
    const { x, z } = VILLAGERS[npc];
    const player = { x: x + 1, z: z + 5 };
    let closed = false;
    for (let i = 0; i < 320; ++i) {
      moveKeeper(pose, npc, player, 0, null, false, 1 / 60);
      closed ||= pose.eyes < 0.2;
    }
    expect(closed).toBe(true);
    player.z = z + 2;
    moveKeeper(pose, npc, player, 0, null, true, 1 / 60);
    const still = { ...pose };
    expect(still).toMatchObject({ near: true, wave: 0, eyes: 1, lean: 0 });
    for (let i = 0; i < 320; ++i) moveKeeper(pose, npc, player, 0, null, true, 1 / 60);
    expect(pose).toEqual(still);
  });
});
