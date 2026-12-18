import { expect, it } from "vitest";
import { createHunt, formingTime, stepHunt } from "../../engine/meadow-hunt";
import { createSwordPose, swingPose } from "./sword-motion";

const player = { x: 0, y: 1.66, z: 10 };

it("keeps the sword on the finishing side for the next cut and recovers after release", () => {
  const h = createHunt(), pose = createSwordPose();
  h.held = true;
  const contacts: number[] = [];
  let previous = 0, maxJump = 0;
  for (let i = 0; i < 180; i++) {
    const was = h.swing?.stage;
    stepHunt(h, 1 / 120, player, 0, false);
    swingPose(pose, h.swing, 1 / 120);
    if (h.started) {
      contacts.push(h.swing!.stage);
      if (h.swing!.stage === 1) expect(pose.yaw).toBeLessThan(-1);
      if (h.swing!.stage === 2) {
        expect(pose.lift).toBeGreaterThan(.65);
        h.held = false;
      }
    }
    if (was !== undefined && !h.swing) expect(pose.reach).toBeGreaterThan(.5);
    if (i > 0) maxJump = Math.max(maxJump, Math.abs(pose.yaw - previous));
    previous = pose.yaw;
  }
  expect(maxJump).toBeLessThan(.4);
  expect(contacts).toEqual([0, 1, 2]);
  expect(pose).toMatchObject({ reach: 0, step: 0, twist: 0, lift: 0 });
});

it("does not snap to a slime behind the player or redirect an aimed skill", () => {
  for (const action of ["cut", "chord"] as const) {
    const h = createHunt();
    stepHunt(h, formingTime, player, 0, false);
    h.buffer = action;
    for (let i = 0; i < 26; i++) stepHunt(h, .01, player, 0, false);
    expect(h.facing).toBe(0);
    expect(h.monsters[0].hp).toBe(30);
  }
});

it("uses movement to turn before impact and releases the locked direction on follow-through", () => {
  const h = createHunt({ damageRandom: () => 0.5 });
  stepHunt(h, formingTime, player, 0, false);
  h.intent = Math.PI;
  h.buffer = "cut";
  const tick = () => stepHunt(h, .01, player, 0, false);
  tick();
  expect(Math.abs(h.facing)).toBeLessThan(.2);
  for (let i = 0; i < 5; i++) tick();
  expect(Math.abs(h.facing)).toBeCloseTo(Math.PI / 2);
  h.intent = 0;
  for (let i = 0; i < 8; i++) tick();
  expect(Math.abs(h.facing)).toBeCloseTo(Math.PI);
  expect(h.monsters[0].hp).toBe(21);
  for (let i = 0; i < 25; i++) tick();
  expect(Math.cos(h.facing)).toBeGreaterThan(Math.cos(.5));
});

const cutsAtFps = [30, 60, 120].flatMap(fps =>
  (["fast", "normal", "slow"] as const).map(speed => ({ fps, speed })),
);
it.each(cutsAtFps)("lands each $speed strike on the damage frame at $fps fps", ({ fps, speed }) => {
  const h = createHunt({ damageRandom: () => 0.5, attackSpeed: speed });
  stepHunt(h, formingTime, player, 0, false);
  const pose = createSwordPose();
  const dt = 1 / fps;
  h.facing = Math.PI;
  h.held = true;
  const contacts = [];
  let lift = 0, coil = 0, follow = 0;
  for (let i = 0; i < fps * 2; i++) {
    stepHunt(h, dt, player, 0, false);
    swingPose(pose, h.swing, dt);
    if (h.swing?.stage === 0) {
      coil = Math.max(coil, pose.twist);
      follow = Math.min(follow, pose.twist);
    }
    lift = Math.max(lift, pose.bound);
    if (!h.impact) continue;
    const swing = h.swing!;
    contacts.push(swing.stage);
    expect(swing.age).toBeCloseTo(swing.contact);
    expect(Math.abs(pose.yaw)).toBeLessThan(.1);
    expect(pose.step).toBeGreaterThan(.1);
    expect(pose.bound).toBeCloseTo(0);
    expect(pose.sink).toBeGreaterThan(0);
    if (swing.stage === 2) h.held = false;
  }
  expect(contacts).toEqual([0, 1, 2]);
  expect(coil - follow).toBeGreaterThan(1.2);
  expect(lift).toBeGreaterThan(.15);
});
