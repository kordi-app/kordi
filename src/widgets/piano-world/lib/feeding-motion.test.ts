import { expect, it } from "vitest";
import { escapeOffset, escapeTurn, routeHeading } from "./feeding-motion";

it("turns away progressively after a miss", () => {
  expect(escapeTurn(0)).toBe(0);
  expect(escapeTurn(135)).toBeCloseTo(escapeTurn(270) / 2);
  expect(escapeTurn(270)).toBe(escapeTurn(1000));
  expect(escapeTurn(270, 5)).toBeLessThan(escapeTurn(135));
  expect(escapeTurn(1000, 5)).toBeLessThan(Math.PI / 2);
  expect(escapeTurn(2500, 5)).toBe(escapeTurn(1000));
});

it("rounds a waypoint through the short angle even across north/south angle wrap", () => {
  const at = (t: number) => routeHeading(Math.PI - .3, -Math.PI + .3, t, .45);
  expect(at(.45)).toBeCloseTo(Math.PI);
  expect(at(.451) - at(.449)).toBeLessThan(.01);
  expect(at(.9)).toBeCloseTo(Math.PI + .3);
});

it("advances along the changing escape heading rather than rotating about the hook", () => {
  let previous = { x: 0, z: 0 };
  for (let t = 20; t <= 1140; t += 20) {
    const next = escapeOffset(.8, t, 4);
    const heading = .8 + escapeTurn(t - 10, 4);
    const dx = next.x - previous.x, dz = next.z - previous.z;
    expect(dx*Math.sin(heading) + dz*Math.cos(heading)).toBeGreaterThan(.98 * Math.hypot(dx,dz));
    previous = next;
  }
});
