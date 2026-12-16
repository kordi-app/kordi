import { afterEach, expect, it, vi } from "vitest";
import { createFishingReel } from "./fishing-reel";

function makeSource() {
  return {
    buffer: null, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(),
    start: vi.fn(), stop: vi.fn(), onended: null as (() => void) | null,
  };
}

const sources: ReturnType<typeof makeSource>[] = [];
const master = { mute: false };
const context = {
  state: "running", currentTime: 2,
  decodeAudioData: async (data: ArrayBuffer) => data,
  createBufferSource() {
    const source = makeSource();
    sources.push(source);
    return source;
  },
  createGain: () => ({ gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    disconnect: vi.fn() }),
};

vi.mock("tone", () => ({ getContext: () => context, getDestination: () => master, connect: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

it("winds once for a small fish and lets the spool slip before winding a heavy catch", async () => {
  const fetchTake = vi.fn(async (url: string) => new Response(url));
  vi.stubGlobal("fetch", fetchTake);
  vi.stubGlobal("document", { hidden: false });
  const player = createFishingReel();
  player.play(20);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(sources).toHaveLength(0); // Never replay a missed cue after the samples arrive.
  player.play(20);
  expect(sources).toHaveLength(1);
  const [light] = sources;
  expect(light.start).toHaveBeenCalledWith(2.02);
  light.onended?.();
  expect(light.disconnect).toHaveBeenCalledOnce();

  player.play(160000);
  expect(sources).toHaveLength(3);
  const [, drag, heavy] = sources;
  expect(drag.start).toHaveBeenCalledWith(2);
  expect(heavy.start.mock.calls[0][0]).toBeCloseTo(2.34);
  expect(heavy.playbackRate.value).toBeLessThan(light.playbackRate.value);
  expect(heavy.stop.mock.calls[0][0]).toBeLessThan(2.94);
  player.stop();
  expect(drag.stop).toHaveBeenLastCalledWith();
  expect(heavy.stop).toHaveBeenLastCalledWith();

  const next = createFishingReel();
  await Promise.resolve();
  master.mute = true;
  next.play(160000);
  master.mute = false;
  context.state = "suspended";
  next.play(160000);
  context.state = "running";
  vi.stubGlobal("document", { hidden: true });
  next.play(160000);
  expect(sources).toHaveLength(3);
  expect(fetchTake).toHaveBeenCalledTimes(2);
});
