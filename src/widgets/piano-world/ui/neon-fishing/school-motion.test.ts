import { expect, it } from "vitest";
import { makeFollowers, steer } from "./school-motion";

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
