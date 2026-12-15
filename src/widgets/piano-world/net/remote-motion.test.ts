import { expect, it } from "vitest";
import { RemoteMotion } from "./remote-motion";

const point = (x: number, h = 0) => ({ x, y: 0, z: 0, h });

it.each([30, 60, 120])("keeps walking speed steady under uneven 10 Hz delivery at %i fps", fps => {
  const movement = new RemoteMotion();
  const dt = 1 / fps;
  let packet = 0, old = 0, x = 0, oldError = 0, error = 0;
  for (let i = 0; i <= 5 * fps; i++) {
    const time = i * dt * 1000;
    const next = packet + 1;
    if (time >= next * 100 + [0, 14, -12, 8, -9][next % 5]) packet++;
    const target = point(packet * .4);
    const current = movement.sample(target, time).x;
    const eased = old + (target.x - old) * (1 - Math.exp(-dt * 12));
    if (i > fps) {
      error += Math.abs((current - x) / dt - 4);
      oldError += Math.abs((eased - old) / dt - 4);
    }
    x = current;
    old = eased;
  }
  expect(error).toBeLessThan(oldError * .4);
});

it("takes the short turn at the angle seam, stops, resumes after idle and resets on warp", () => {
  const motion = new RemoteMotion();
  motion.sample(point(0, 3.1), 0);
  const stop = point(.5, -3.1);
  motion.sample(stop, 100);
  const mid = motion.sample(stop, 185);
  expect(mid.x).toBeCloseTo(.25);
  expect(mid.h).toBeCloseTo(Math.PI);
  expect(motion.sample(stop, 300).x).toBe(.5);
  expect(motion.sample(point(1), 4000).x).toBe(.5);
  expect(motion.sample(point(1), 4150).x).toBe(1);
  expect(motion.sample(point(80), 4200).x).toBe(80);
  expect(motion.reset).toBe(true);
});

it("keeps a passenger attached between delayed samples and releases after jumping", () => {
  const motion = new RemoteMotion();
  const aboard = { ...point(-70), z: -43, y: 8, ride: 123 };
  const jump = { ...point(-70), z: -42.9, y: 8.6 };
  motion.sample(aboard, 0);
  expect(motion.sample(jump, 100).ride).toBe(123);
  expect(motion.sample(jump, 240).ride).toBeUndefined();
  expect(motion.sample(jump, 240).y).toBe(8.6);
});
