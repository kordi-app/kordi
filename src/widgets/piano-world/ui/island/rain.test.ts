import { expect, it } from "vitest";
import { createRain } from "./rain";

const origin = { x: 0, y: 0, z: 0 };

it.each([280, 540])("varies streak length, brightness and fall period for %i drops", count => {
  const update = createRain(count);
  const vertices = new Float32Array(count * 6);
  const colors = new Float32Array(count * 8).fill(1);
  update(30, origin, vertices, colors);
  const before = vertices.slice();
  update(31, origin, vertices, colors);
  const lengths = new Set<number>(), brightness = new Set<number>();
  let repeated = 0;
  for (let i = 0; i < count; i++) {
    const k = i * 6;
    if (Math.abs(vertices[k + 1] - before[k + 1]) < .05) repeated++;
    lengths.add(Math.round((vertices[k + 1] - vertices[k + 4]) * 100));
    brightness.add(Math.round(colors[i * 8 + 7] * 100));
    expect(colors[i * 8 + 3]).toBeLessThanOrEqual(colors[i * 8 + 7]);
  }
  expect(repeated).toBeLessThan(count * .05);
  expect(lengths.size).toBeGreaterThan(15);
  expect(brightness.size).toBeGreaterThan(20);
});

it("leaves nearby drops in place when the player moves or jumps", () => {
  const update = createRain(180);
  const vertices = new Float32Array(180 * 6);
  const colors = new Float32Array(180 * 8);
  update(12, origin, vertices, colors);
  const before = vertices.slice();
  update(12, { x: 1, y: .5, z: -1 }, vertices, colors);
  let checked = 0;
  for (let i = 0; i < vertices.length; i += 6) {
    if (Math.abs(before[i]) > 10 || Math.abs(before[i + 2]) > 10 || before[i + 1] < -1) continue;
    expect(vertices[i] + 1).toBeCloseTo(before[i]);
    expect(vertices[i + 1] + .5).toBeCloseTo(before[i + 1]);
    expect(vertices[i + 2] - 1).toBeCloseTo(before[i + 2]);
    checked++;
  }
  expect(checked).toBeGreaterThan(60);
});
