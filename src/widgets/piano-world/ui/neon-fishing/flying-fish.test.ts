import { expect, it } from "vitest";
import { advanceGlide } from "./flying-fish";
import { makeFollowers } from "./school-motion";

const lead = { x: 26, z: 68 };
const water = () => true;
const swimmer = () => ({ ...makeFollowers(3)[0], ...lead, heading: 0, lag: 0 });

it("glides along its bearing and resumes swimming at the actual splash point", () => {
  const member = swimmer();
  expect(advanceGlide(member, lead, 0, 12, .016, water, true)).toBe(true);
  const flight = member.glide!;
  expect(flight.dx).toBeCloseTo(0);
  expect(flight.height).toBeGreaterThan(.5);
  advanceGlide(member, lead, 0, 12 + flight.duration / 2, .016, water, true);
  expect(member.z).toBeCloseTo(lead.z + flight.dz / 2);
  advanceGlide(member, lead, 0, 12 + flight.duration + .001, .016, water, true);
  expect(member.glide).toBeUndefined();
  expect(member.z).toBeCloseTo(lead.z + flight.dz);
  expect(member.pace).toBeGreaterThan(0);
  expect(advanceGlide(member, lead, 0, 13, .016, water, true)).toBe(false);
});

it("staggers the shoal and skips obstacles, reduced motion and suspended frames", () => {
  const member = swimmer();
  expect(advanceGlide(member, lead, 0, 12, .016, p => Math.abs(p.z - 69) > .3, true)).toBe(false);
  expect(advanceGlide(member, lead, 0, 12, .016, water, false)).toBe(false);
  expect(advanceGlide(member, lead, 0, 12, 3, water, true)).toBe(false);
  member.lag = 200;
  expect(advanceGlide(member, lead, 0, 12, .016, water, true)).toBe(false);
  expect(advanceGlide(member, lead, 0, 12.33, .016, water, true)).toBe(true);
  expect(advanceGlide(member, lead, 0, 12.4, .016, water, false)).toBe(false);
  expect(member.glide).toBeUndefined();
});
