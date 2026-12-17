import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFishingBites } from "./fishing-bite";
import { millrace } from "./millrace";
import { wheelCentre } from "../engine/citadel";

const source = () => ({
  buffer: null, loop: false, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(),
  onended: null as (() => void) | null,
});
const gain = () => ({ gain: { value: 0, setTargetAtTime: vi.fn() }, disconnect: vi.fn() });
const master = { mute: false };
const context = {
  state: "running", currentTime: 2,
  createBuffer: (_: number, size: number) => ({ getChannelData: () => new Float32Array(size) }),
  createBufferSource: vi.fn(source),
  createGain: vi.fn(gain),
  decodeAudioData: async (data: ArrayBuffer) => ({ url: new TextDecoder().decode(data), duration: 8 }),
};
vi.mock("tone", () => ({ getContext: () => context, getDestination: () => master, connect: vi.fn() }));
vi.mock("@/shared/lib/audio", () => ({ isAudioStarted: () => true }));
vi.mock("../world-clock", () => ({ worldNow: () => 18250 }));

const loaded = () => new Promise(resolve => setTimeout(resolve, 0));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("document", Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(url)));
});
afterEach(() => vi.unstubAllGlobals());

it("plays the decisive splash on time, never replaying a missed cue after decoding", async () => {
  const bites = createFishingBites();
  bites.play(true);
  bites.play();
  expect(context.createBufferSource).toHaveBeenCalledOnce();
  await loaded();
  expect(context.createBufferSource).toHaveBeenCalledOnce();
  bites.play(true);
  bites.play();
  const [fallback, tap, tug] = context.createBufferSource.mock.results.map(r => r.value);
  expect(fallback.stop).toHaveBeenCalledOnce();
  expect(tap.buffer.url).toBe("/audio/fishing/nibble.wav");
  expect(tug.buffer.url).toBe("/audio/fishing/bite.wav");
  expect(tap.stop).toHaveBeenCalledOnce();
  expect(context.createGain.mock.results[1].value.gain.value).toBeLessThan(context.createGain.mock.results[2].value.gain.value);
  tap.onended();
  bites.stop();
  expect(tug.stop).toHaveBeenCalledOnce();
  master.mute = true;
  bites.play();
  master.mute = false;
  document.dispatchEvent(new Event("visibilitychange"));
  Object.assign(document, { hidden: true });
  bites.play(true);
  expect(context.createBufferSource).toHaveBeenCalledTimes(3);
});

it("keeps the paddles at the wheel and matches the two rotor phases across region changes", async () => {
  const axle = { x: -4.15, y: 1.2, z: 9 };
  const early = millrace(axle)!;
  early.update(axle.x, axle.y, axle.z);
  early.dispose();
  await loaded();
  expect(context.createBufferSource).not.toHaveBeenCalled();

  const village = millrace(axle)!;
  await loaded();
  village.update(30, 1, 0);
  expect(context.createBufferSource).not.toHaveBeenCalled();
  village.update(axle.x, axle.y, axle.z);
  const [stream, wheel] = context.createBufferSource.mock.results.map(r => r.value);
  expect(stream.loop && wheel.loop).toBe(true);
  expect(wheel.start).toHaveBeenCalledWith(0, 2.25);
  document.dispatchEvent(new Event("visibilitychange"));
  for (const result of context.createGain.mock.results.slice(-2))
    expect(result.value.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 2, .18);
  village.dispose();
  for (const node of [stream, wheel]) {
    expect(node.stop).toHaveBeenCalledOnce();
    expect(node.disconnect).toHaveBeenCalledOnce();
  }

  const keep = millrace()!;
  await loaded();
  keep.update(-1, 12, 19);
  expect(context.createBufferSource).toHaveBeenCalledTimes(3);
  expect(context.createBufferSource.mock.results[2].value.buffer).toMatchObject({ url: "/audio/millrace/stream.wav" });
  keep.update(...wheelCentre);
  const paddle = context.createBufferSource.mock.results[3].value;
  expect(paddle.buffer).toMatchObject({ url: "/audio/millrace/wheel.wav" });
  expect(paddle.start).toHaveBeenCalledWith(0, 2.75);
  expect(fetch).toHaveBeenCalledTimes(2);
  keep.dispose();
});
