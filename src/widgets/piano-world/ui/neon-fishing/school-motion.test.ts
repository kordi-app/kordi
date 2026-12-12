import { expect, it } from "vitest";
import { followTurn, makeFollowers, steer, swimHeading } from "./school-motion";

const water = () => true;

it("lets the leader reverse without dragging or spinning the school with it", () => {
  const members = makeFollowers(87);
  const lead = { x: 23, z: 9 };
  for (const m of members) steer(m, members, lead, 0, .016, 0, 0, false, water);
  for (let frame = 1; frame <= 240; frame++) {
    lead.z += frame < 90 ? .009 : -.009;
    for (const m of members) {
      const { x, z, heading } = m;
      steer(m, members, lead, frame < 90 ? 0 : Math.PI, .016, frame * .016, 0, false, water);
      const dx = m.x - x, dz = m.z - z;
      expect(Math.abs(m.heading - heading)).toBeLessThan(.09);
      expect(dx * Math.sin(m.heading) + dz * Math.cos(m.heading)).toBeCloseTo(Math.hypot(dx, dz), 6);
      expect(Math.hypot(m.x - lead.x, m.z - lead.z)).toBeLessThan(2);
    }
    if (frame === 100) expect(Math.abs(members[0].course)).toBeGreaterThan(Math.abs(members.at(-1)!.course));
  }
});

it("keeps the shoal in water even while scattering", () => {
  const members = makeFollowers(7);
  const shore = (p: { x: number }) => p.x < 1;
  for (let i = 0; i < 320; i++) {
    for (const m of members) {
      steer(m, members, { x: .8, z: 0 }, Math.PI / 2, .025, i / 40, i < 60 ? 1 : 0, false, shore);
      expect(shore(m)).toBe(true);
    }
  }
});

it("keeps reduced-motion offsets steady", () => {
  const members = makeFollowers(8);
  const fish = members[0], lead = { x: 0, z: 0 };
  steer(fish, members, lead, 1, .01, 0, 0, true, water);
  const last = { ...fish };
  steer(fish, members, lead, 1, .02, 23, 0, true, water);
  expect(fish).toEqual(last);
});

it("banks through a reversal without snapping or reversing across the angle seam", () => {
  for (const hz of [30, 60, 120]) {
    const state = { heading: 0, yawRate: 0 };
    for (let frame = 0; frame < 2*hz; frame++) {
      const before = state.heading;
      const next = swimHeading(state, Math.PI - .01 + .02*(frame%2), 1/hz, 1.4, 0);
      expect(Math.abs(next-before)).toBeLessThan(3/hz);
      if (frame < hz/2) expect(next).toBeGreaterThan(before);
    }
    expect(state.heading).toBeCloseTo(Math.PI, 1);
    expect(Math.abs(state.yawRate)).toBeLessThan(.1);
  }
});

it("lets a long tail finish a turn after the head, independently of frame rate", () => {
  const long = { tailBank: 0 }, short = { tailBank: 0 };
  followTurn(short, 1, .75, .1);
  followTurn(long, 1, 2.33, .1);
  expect(long.tailBank).toBeGreaterThan(0);
  expect(long.tailBank).toBeLessThan(short.tailBank);
  expect(followTurn(long, -1, 2.33, 1/60)).toBeGreaterThan(0);
  for (const fps of [30,60,120]) {
    const state = { tailBank: 0 };
    for (let i=0; i<fps/2; i++) followTurn(state, 1, 2.33, 1/fps);
    expect(state.tailBank).toBeCloseTo(followTurn({}, 1, 2.33, .5), 6);
    for (let i=0; i<fps*2; i++) followTurn(state, 0, 2.33, 1/fps);
    expect(state.tailBank).toBeLessThan(.001);
  }
});
