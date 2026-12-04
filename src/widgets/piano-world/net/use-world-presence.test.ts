import { afterEach, expect, it, vi } from "vitest";
import { createMoveEncoder } from "./use-world-presence";

vi.mock("@/entities/character", () => ({ IDLE_ROD: {} }));
vi.mock("@/shared/api", () => ({ bffClient: {} }));

afterEach(() => vi.restoreAllMocks());

it("skips idle work and sends the first changed position after idle on that frame", () => {
  let time = 0;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  const encode = createMoveEncoder();
  const report = (x: number) => encode(x, -0.125, 1.234, 2.345, null, null);
  expect(JSON.parse(report(1.125)!)).toEqual({ x: 1.13, y: -0.13, z: 1.23, h: 2.35, m: null, e: null });

  const stringify = vi.spyOn(JSON, "stringify");
  const round = vi.spyOn(Number.prototype, "toFixed");
  const idleFrames = [];
  for (time = 16; time <= 1000; time += 16) idleFrames.push(report(1.125));
  const serialized = stringify.mock.calls.length;
  const rounded = round.mock.calls.length;
  expect(idleFrames.every((frame) => frame === null)).toBe(true);
  expect(serialized).toBe(0);
  expect(rounded).toBe(0);

  expect(report(1.126)).toBeNull(); // same wire position
  time += 1;
  expect(JSON.parse(report(1.14)!)).toMatchObject({ x: 1.14 });
  time += 99;
  expect(report(2)).toBeNull();
  time += 1;
  expect(JSON.parse(report(2)!)).toMatchObject({ x: 2 });
});

it("sends immediate changed contacts and confirms the last one once while standing still", () => {
  let time = 5;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  const encode = createMoveEncoder();
  const report = (m: number | null, changed = false) => encode(1, 0.5, 2, 0, m, null, changed);
  expect(report(null)).toBeTruthy();
  time += 5;
  const touch = report(60, true);
  expect(JSON.parse(touch!)).toMatchObject({ m: 60 });
  time += 5;
  expect(JSON.parse(report(null, true)!)).toMatchObject({ m: null });
  time += 5;
  expect(report(60, true)).toBe(touch);
  time += 99;
  expect(report(60)).toBeNull();
  time += 1;
  expect(report(60)).toBe(touch);
  time += 200;
  expect(report(60)).toBeNull();
});

it("preserves heading, height and emote changes and announces the current pose on reconnect", () => {
  let time = 0;
  vi.spyOn(performance, "now").mockImplementation(() => time);
  const encode = createMoveEncoder();
  expect(encode(0, 0, 0, 0, null, null)).toBeTruthy();
  time += 100;
  expect(JSON.parse(encode(0, 0, 0, 1, null, null)!)).toMatchObject({ h: 1 });
  time += 100;
  expect(JSON.parse(encode(0, 1, 0, 1, null, null)!)).toMatchObject({ y: 1 });
  time += 100;
  const wave = encode(0, 1, 0, 1, null, "wave");
  expect(JSON.parse(wave!)).toMatchObject({ e: "wave" });
  expect(createMoveEncoder()(0, 1, 0, 1, null, "wave")).toBe(wave);
});
