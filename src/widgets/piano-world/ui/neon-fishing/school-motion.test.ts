import { expect, it } from "vitest";
import { oceanShadowPose, schoolNear, schoolRevision, visibleSchool } from "../../fishing-water";
import { isFishingWater } from "../../engine/hall-shore";
import { specimen } from "../../lib/fish-record";
import { shadowSize } from "./fish-scale";
import { advanceCentre, trackSwim, followTurn, makeFollowers, steer, swimHeading } from "./school-motion";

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

it("brakes on a close strike instead of pulling the shadow backwards under the bait", () => {
  const state = { centre: { x: 0, z: 1 } };
  const point = { x: 0, z: .8 };
  advanceCentre(state, point, 0, 1/60, 1, water);
  expect(point.z).toBe(1);
  point.z = .8;
  advanceCentre(state, point, Math.PI, 1/60, 1, water);
  expect(point.z).toBeLessThan(1);
});

it("keeps a barracuda moving head first through the reef turn and pursuit", () => {
  const at = 1796749200000;
  const fish = schoolNear("front", {x:-10,z:58}, 5, at, isFishingWater.bind(null, false))
    .find(f => f.key === "-3:14")!;
  expect(fish.species).toBe("barracuda");
  for (const hz of [30,60,120]) {
    const state = {};
    let previous, travelled = 0;
    for (let frame = 0; frame < hz * 120; frame++) {
      const point = oceanShadowPose(fish, at + frame*1000/hz, fish.water, {x:0,z:0,facing:0});
      const heading = trackSwim(state, point, point.facing, 1/hz, 2.3, 0, fish.water);
      if (previous) {
        const dx = point.x-previous.x, dz = point.z-previous.z;
        if (dx*Math.sin(heading) + dz*Math.cos(heading) < -1e-7 || !fish.water(point))
          throw new Error(`Invalid barracuda step at ${hz}Hz, frame ${frame}`);
        travelled += Math.hypot(dx,dz);
      }
      previous = point;
    }
    expect(travelled).toBeGreaterThan(10);
  }
});

it("carries a long body forward through a U-turn without circling the new course", () => {
  for (const hz of [30, 60, 120]) {
    const state = { centre: { x: 0, z: 0 }, heading: 0 };
    let rotation = 0, width = 0;
    for (let i = 0; i <= 10 * hz; i++) {
      const { x, z } = state.centre;
      const before = state.heading;
      const target = { x: 0, z: -.25 * i / hz };
      const heading = trackSwim(state, target, Math.PI, 1/hz, 4, 0, water);
      const angle = Math.abs(heading - before);
      const forward = (target.x-x)*Math.sin(heading) + (target.z-z)*Math.cos(heading);
      if (angle * hz > .7) expect(forward).toBeGreaterThan(.3 * angle);
      width = Math.max(width, Math.abs(target.x));
      rotation += angle;
    }
    expect(width).toBeGreaterThan(.6);
    expect(rotation).toBeLessThan(1.6 * Math.PI);
    expect(Math.abs(state.centre.x)).toBeLessThan(.25);
  }
});

it("rounds the submerged rock at the front pier before the clipped chase reverses", () => {
  const at = 1796749200000 + 65600;
  const fish = schoolNear("front", {x:-10,z:58}, 5, at, isFishingWater.bind(null, false))
    .find(f => f.key === "-3:14")!;
  for (const hz of [30, 60, 120]) {
    const state = {};
    let pivot = 0;
    let previous: { x: number; z: number; heading: number } | undefined;
    for (let frame = 0; frame < hz * 8; frame++) {
      const point = oceanShadowPose(fish, at + frame*1000/hz, fish.water, {x:0,z:0,facing:0});
      const heading = trackSwim(state, point, point.facing, 1/hz, 1.901, 0, fish.water);
      if (previous && Math.hypot(point.x-previous.x,point.z-previous.z) < 1e-5) {
        pivot += Math.abs(heading-previous.heading);
      }
      previous = { ...point, heading };
    }
    expect(pivot).toBeLessThan(.25);
  }
});

it("commits to one way out of a corner even if the route points back into it", () => {
  const shore = (p: { x: number; z: number }) => p.x <= 0 && p.z <= 0;
  for (const hz of [30, 60, 120]) {
    const fish = { centre: { x: -.015, z: -.015 }, heading: Math.PI / 4, yawRate: 0 };
    const member = makeFollowers(7)[0];
    member.heading = member.course = Math.PI / 4;
    member.x = member.z = -.015;
    let escape = 0, followerEscape = 0, maxTurn = 0;
    for (let i = 0; i < hz * 3; i++) {
      const target = { x: -.01, z: -.01 };
      const old = member.heading;
      const facing = Math.PI / 4 + (i % 2 ? .02 : -.02);
      trackSwim(fish, target, facing, 1 / hz, 1.5, 0, shore);
      steer(member, [member], { x: -.01, z: -.01 }, facing, 1 / hz, i / hz, 0, false, shore);
      expect(shore(target) && shore(member)).toBe(true);
      maxTurn = Math.max(maxTurn, Math.abs(member.heading - old) * hz);
      escape = Math.max(escape, Math.hypot(target.x, target.z));
      followerEscape = Math.max(followerEscape, Math.hypot(member.x, member.z));
    }
    expect(escape).toBeGreaterThan(.3);
    expect(followerEscape).toBeGreaterThan(.3);
    expect(maxTurn).toBeLessThanOrEqual(4.62);
  }
});

it("does not loop back after the hammerhead passes the rock by the front pier", () => {
  const at = 1796713305600;
  const fish = visibleSchool("front", { x: 1, z: 61 }, at).find(f => f.key === "1:15")!;
  expect(fish.species).toBe("hammerhead");
  const sample = specimen(fish.species, fish.key, schoolRevision(at), fish.generation);
  const [, size] = shadowSize(fish.species, sample.mm);
  for (const hz of [30, 60, 120]) {
    const state = {};
    let previous, rotation = 0, travel = 0;
    for (let frame = 0; frame < 11.4 * hz; frame++) {
      const point = oceanShadowPose(fish, at + frame * 1000 / hz, fish.water, { x: 0, z: 0, facing: 0 });
      const heading = trackSwim(state, point, point.facing, 1 / hz, size, 0, fish.water);
      if (previous) {
        const angle = Math.abs(heading - previous.heading);
        expect(angle * hz).toBeLessThan(1.35);
        rotation += angle;
        travel += Math.hypot(point.x - previous.x, point.z - previous.z);
      }
      expect(fish.water(point)).toBe(true);
      previous = { ...point, heading };
    }
    expect(rotation).toBeLessThan(2 * Math.PI);
    expect(travel).toBeGreaterThan(2);
  }
});
