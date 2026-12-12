import { expect, it } from "vitest";
import { makeFollowers, steer } from "./school-motion";

it("turns through the school in waves and keeps the stragglers close", () => {
  const members = makeFollowers(87);
  for (const m of members) {
    steer(m, 0, .016, 0, 0, false);
    for (let frame = 1; frame <= 10; frame++) steer(m, Math.PI / 2, .016, frame * .016, 0, false);
    expect(Math.hypot(m.x, m.z)).toBeLessThan(1.2);
    expect(m.travel).toBeLessThan(m.heading);
  }
  expect(members[0].heading).toBeGreaterThan(members.at(-1)!.heading);
  expect(new Set(members.map(m => m.phase)).size).toBe(members.length);
});

it("keeps reduced-motion offsets steady", () => {
  const [fish] = makeFollowers(8);
  steer(fish, 1, .01, 0, 0, true);
  const last = { ...fish };
  steer(fish, 1, .02, 23, 0, true);
  expect(fish).toEqual(last);
});
