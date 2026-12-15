import { expect, it } from "vitest";
import { groundAt, idleInput, SPEED } from "./physics";
import { createPlayerSim, jumpAndFall, walk } from "./player";
import { REGIONS } from "./regions";
import { TERRAINS } from "./terrains";

import { points, links, type Waypoint } from "./citadel-paths.fixture";

function follow(route: Waypoint[], speed: number, dt: number) {
  const region = REGIONS.citadel;
  const input = idleInput();
  const [x, y, z] = route[0];
  const sim = createPlayerSim({ x, y, z, set() {} });
  const motion = { phase: 0, amount: 0, emote: null, land: 0, stretch: 0, lean: 0, bank: 0 };
  const env = { bounds: region.bounds!, island: TERRAINS.citadel, course: null, props: [], players: [] };
  for (const [tx, ty, tz] of route.slice(1)) {
    let reached = false;
    for (let i = 0; i < 16 / dt; i++) {
      const p = sim.pos;
      const dx = tx - p.x,
        dz = tz - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.22 && !sim.airborne && Math.abs(p.y - ty) < 0.27) {
        reached = true;
        break;
      }
      const power = Math.min(speed, distance * 0.92);
      input.stickX = (power * dx) / (distance || 1);
      input.stickZ = (power * dz) / (distance || 1);
      walk(sim, input, dt, env, motion);
      jumpAndFall(sim, motion, dt, groundAt(region, p.x, p.z, p.y), { pressed: false, held: false, buffer: 0 }, env);
      if (p.y < -2) break;
    }
    if (!reached)
      throw new Error(
        "target " + [tx, ty, tz] + " stalled " + [sim.pos.x, sim.pos.y, sim.pos.z].map((n) => n.toFixed(2)),
      );
  }
  expect(sim.airborne).toBe(false);
}

for (const [key, via] of Object.entries(links)) {
  const path = [points[key[0]], ...via, points[key[1]]];
  it("walks " + key, () => follow(path, 0.72, 1 / 60));
  if (key !== "RF" && key !== "SC") it("returns " + key, () => follow([...path].reverse(), 0.72, 1 / 60));
  else it("runs down " + key, () => follow(path, 1, 1 / 30));
}

it("steps out onto the sightline above the jail lamps", () => {
  follow([points.D, [-11, 32, -13.62]], 0.72, 1 / 60);
  follow([points.B, [-10.5, 6, -14], [-10.5, 6, -16.4]], 0.72, 1 / 60);
});

it("keeps every walking route connected when the freight car is away", () => {
  for (const start of Object.keys(points)) {
    const reached = new Set([start]);
    for (const from of reached) {
      for (const edge of Object.keys(links)) {
        if (edge === "RF" || edge === "SC") continue;
        if (edge.includes(from)) reached.add(edge.replace(from, ""));
      }
    }
    expect(reached.size).toBe(19);
  }
});

it("brings equal walking speeds to the hull and the side window within a second", () => {
  function distance(code: string) {
    let length = 0;
    for (let i = 1; i < code.length; i++) {
      const path = [points[code[i - 1]], ...links[code.slice(i - 1, i + 1)], points[code[i]]];
      for (let j = 1; j < path.length; j++)
        length += Math.hypot(path[j][0] - path[j - 1][0], path[j][2] - path[j - 1][2]);
    }
    return length;
  }
  expect(Math.abs(distance("EGWHSD") - distance("EGCLJB"))).toBeLessThan(SPEED);
  expect(Math.abs(distance("EGWHSDQ") - distance("EGCLJBPQ"))).toBeLessThan(SPEED);
});

it("clears turns when walking or running off the centre line", () => {
  for (const [key, via] of Object.entries(links)) {
    const path = [points[key[0]], ...via, points[key[1]]];
    for (const [dx, dz] of [[-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]]) {
      const lane = path.map(([x, y, z]): Waypoint => [x + dx, y, z + dz]);
      follow(lane, 1, 1 / 30);
      if (key !== "RF" && key !== "SC") follow(lane.reverse(), 0.72, 1 / 60);
    }
  }
});

it("walks up the outer edge of the wheel stair and straight through the side window", () => {
  for (const x of [30.3, 30.5, 30.7]) follow([[x, 3, 33], [x, 7, 21]], 0.72, 1 / 60);
  const window: Waypoint[] = [[22, 28, -9], [34, 28, -9]];
  follow(window, 1, 1 / 30);
  follow(window.reverse(), 0.72, 1 / 60);
});
