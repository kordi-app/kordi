import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createHunt, formingTime, roamRadius, stepHunt } from "../../engine/meadow-hunt";
import { wrapAngle } from "../../engine/physics";
import { HallModelLoader } from "../hall-model-loader";
import { buildBellLamb } from "./bell-lamb";

it("steps on all four hooves while turning and walking home after a missed charge", async () => {
  const bytes = readFileSync(new URL("../../../../../public/world/models/bell-lamb.glb", import.meta.url));
  const { scene } = await new HallModelLoader().parseAsync(Uint8Array.from(bytes).buffer, "");
  const hunt = createHunt({ field: "pasture", damageRandom: () => .5 });
  const lamb = hunt.monsters[0];
  const player = { x: lamb.x, y: 0, z: lamb.z + 3.5 };
  const actor = buildBellLamb(scene, lamb, hunt.heightAt);
  const legs = ["FrontL", "FrontR", "BackL", "BackR"].map(name => ({
    part: actor.body.getObjectByName(name)!, turn: [] as number[], walk: [] as number[],
  }));
  const tick = (dt: number) => {
    stepHunt(hunt, dt, player, 0, false);
    actor.pose(hunt.time);
  };
  try {
    tick(formingTime);
    hunt.facing = Math.PI;
    hunt.buffer = "cut";
    for (let i = 0; i < 12; i++) tick(1 / 60);
    expect(lamb.rush).not.toBeNull();
    player.z = lamb.home.z + 12;
    // Run past the original target, stop, pivot, then return without a hop or aggro.
    let farthest = 0;
    for (let i = 0; i < 260; i++) {
      const { yaw, z } = lamb;
      tick(1 / 60);
      farthest = Math.max(farthest, lamb.z - lamb.home.z);
      const rotation = Math.abs(wrapAngle(lamb.yaw - yaw));
      expect(rotation).toBeLessThan(.14);
      if (lamb.aggro || lamb.hop || lamb.bounce || lamb.rush) continue;
      for (const { part, turn, walk } of legs) {
        if (rotation > .01) turn.push(part.rotation.z);
        if (lamb.z < z) walk.push(part.rotation.x);
      }
    }
    expect(farthest).toBeGreaterThan(5);
    expect(lamb.z - lamb.home.z).toBeLessThanOrEqual(roamRadius);
    for (const { part, turn, walk } of legs) {
      expect(Math.max(...turn) - Math.min(...turn), part.name + " pivot").toBeGreaterThan(.2);
      expect(Math.max(...walk) - Math.min(...walk), part.name + " stride").toBeGreaterThan(.8);
      expect(part.rotation.x).toBeCloseTo(0, 2);
    }
  } finally {
    actor.dispose();
  }
});
