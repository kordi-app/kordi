import { expect, it } from "vitest";
import { FISH, SPECIES } from "../../lib/fishing-catalog";
import { approachMs, LONG_FISH_MM, planEncounter } from "../../lib/fishing-encounter";
import { isFishingWater } from "../../engine/hall-shore";
import { feedingStep, feedingTurn } from "./feeding-turn";
import { fishMeasurements, shadowSize } from "./fish-scale";

it("gives every large specimen time to turn fully before its mouth reaches the hook", () => {
  const target = { x: .01, z: -.4 };
  const source = { x: 0, z: 0, heading: 0 };
  for (const fish of SPECIES) {
    const [, , , side, forward] = fishMeasurements[fish];
    for (const scale of [.7, 1, 1.3]) {
      const mm = Math.round(FISH[fish].cm * 10 * scale);
      const [, size] = shadowSize(fish, mm);
      if (FISH[fish].cm >= 100) expect(mm, fish).toBeGreaterThanOrEqual(LONG_FISH_MM);
      if (mm < LONG_FISH_MM) {
        expect(approachMs(mm, 300, source, source.heading, target)).toBe(300);
        continue;
      }
      const travel = approachMs(mm, 300, source, source.heading, target);
      const plan = feedingTurn(source, target, null, size, side, forward, travel);
      expect(travel, fish).toBeGreaterThan(1800);
      const peak = feedingStep(plan, plan.duration / 2);
      expect(Math.abs(peak.yawRate), fish).toBeLessThan(2.6);
      const { x, z, heading, yawRate, contact } = feedingStep(plan, travel);
      expect(heading).toBeCloseTo(Math.atan2(target.x, target.z), 6);
      const c = Math.cos(heading), s = Math.sin(heading);
      expect(x + size * (c * side + s * forward), fish).toBeCloseTo(target.x, 6);
      expect(z + size * (c * forward - s * side), fish).toBeCloseTo(target.z, 6);
      expect(contact).toBe(1);
      expect(yawRate).toBe(0);
    }
  }
});

it("turns from the visible hammerhead centre without pulling it under a cast behind it", () => {
  const source = { x: 3, z: .5, heading: 0, centre: { x: 2, z: 0 } };
  const [, , , side, forward] = fishMeasurements.hammerhead;
  const plan = feedingTurn(source, { x: 2.01, z: -.56 }, null, 5.79, side, forward, 4266);
  expect(feedingStep(plan, 0)).toMatchObject({ ...source.centre, heading: 0, yawRate: 0, contact: 0 });
  const early = feedingStep(plan, 450);
  expect(Math.hypot(early.x - 2, early.z)).toBeLessThan(.4);
  expect(early.heading).toBeLessThan(.2);
  expect(plan.end.heading).toBeGreaterThan(3);
  const last = feedingStep(plan, plan.duration - 16);
  expect(Math.hypot(last.x - plan.end.x, last.z - plan.end.z)).toBeLessThan(.001);
});

it("follows the reef waypoint without resetting the turn or crossing the long way around ±π", () => {
  const source = { x: 0, z: 3, heading: Math.PI - .1 };
  const via = { x: .2, z: 2 };
  const plan = feedingTurn(source, { x: -.2, z: -2 }, via, 4, 0, .45, 1300);
  const time = plan.duration * plan.split;
  const step = feedingStep(plan, time);
  expect(step.x).toBeCloseTo(via.x);
  expect(step.z).toBeCloseTo(via.z);
  expect(step.yawRate).toBeGreaterThan(0);
  expect(feedingStep(plan, time + 1).yawRate).toBeCloseTo(feedingStep(plan, time - 1).yawRate, 2);
  expect(plan.end.heading - source.heading).toBeCloseTo(.2, 2);
});

it("matches the account encounter and shifts the tap and bite together after a wide turn", () => {
  const cast = (at: number, x: number, z: number) => planEncounter("front", { x, z }, at,
    "basic", false, {}, 0, false, isFishingWater.bind(null, false), () => .6);
  const at = 1796713285600;
  const rear = cast(at, 11.008300535420604, 62.22051012047051);
  expect(rear).toMatchObject({
    shadow: "1:15", fish: "hammerhead", encounter: { notice: 1580, arrival: 5846, taps: [1975] },
    bite: at + 9796, end: at + 11306,
  });
  const side = cast(1796713264600, 15.535357264832802, 64.28900980772646);
  expect(side).toMatchObject({ shadow: rear.shadow, encounter: { notice: 1580, arrival: 4336 } });
  expect(side.end - side.bite).toBe(rear.end - rear.bite);
});

it("allows larger turns more time at the same distance and leaves small fish alone", () => {
  const from = { x: 0, z: 0 }, target = { x: 0, z: 2 };
  const time = (heading: number, mm = 2000) => approachMs(mm, 650, from, heading, target);
  expect(time(Math.PI, 300)).toBe(650);
  expect(time(0)).toBeLessThan(time(Math.PI / 2));
  expect(time(Math.PI / 2)).toBeLessThan(time(Math.PI));
  expect(time(Math.PI)).toBeLessThan(time(Math.PI, 3000));
});
