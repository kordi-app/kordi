import { expect, it } from "vitest";
import { escapeTurn, routeHeading } from "./feeding-motion";

it("turns away progressively after a miss", () => {
  expect(escapeTurn(0)).toBe(0);
  expect(escapeTurn(135)).toBeCloseTo(escapeTurn(270) / 2);
  expect(escapeTurn(270)).toBe(escapeTurn(1000));
  expect(escapeTurn(270, 5)).toBeLessThan(escapeTurn(135));
  expect(escapeTurn(1000, 5)).toBe(escapeTurn(1000));
});

it("rounds a waypoint through the short angle even across north/south angle wrap", () => {
  const at = (t: number) => routeHeading(Math.PI - .3, -Math.PI + .3, t, .45);
  expect(at(.45)).toBeCloseTo(Math.PI);
  expect(at(.451) - at(.449)).toBeLessThan(.01);
  expect(at(.9)).toBeCloseTo(Math.PI + .3);
});
