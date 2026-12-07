import { beforeEach, expect, it, vi } from "vitest";
import { playFootfall, preloadPlazaFootfalls, stopFootfalls } from "./footfalls";
import type { Footstep } from "../engine/footsteps";

const output = vi.hoisted(() => {
  const link = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const sources: { buffer: { getChannelData(): Float32Array } | null; onended: (() => void) | null; stop(): void }[] = [];
  const master = { mute: false };
  const ctx = {
    state: "running",
    decodeAudioData: vi.fn(async (bytes: ArrayBuffer) => ({ getChannelData: () => new Float32Array([bytes.byteLength]) })),
    createBuffer: (_channels: number, count: number) => {
      const pcm = new Float32Array(count);
      return { getChannelData: () => pcm };
    },
    createBufferSource() {
      const source = { ...link(), buffer: null, onended: null as (() => void) | null, playbackRate: { value: 1 },
        start: vi.fn(), stop() { this.onended?.(); } };
      sources.push(source);
      return source;
    },
    createGain: () => ({ ...link(), gain: { value: 0 } }),
    createStereoPanner: () => ({ ...link(), pan: { value: 0 } }),
  };
  return { master, ctx, sources };
});
vi.mock("tone", () => ({ getContext: () => output.ctx, getDestination: () => output.master, connect: vi.fn() }));

const step: Footstep = { local: false, material: "stone", landing: false, pan: .4, volume: .23 };
beforeEach(() => {
  stopFootfalls();
  output.sources.length = 0;
  output.master.mute = false;
  output.ctx.state = "running";
});

it("holds the actual audio graph to three remote sources plus one local voice in a crowd of 50", () => {
  for (let i = 0; i < 50; i++) playFootfall(step);
  expect(output.sources).toHaveLength(3);
  playFootfall({ ...step, local: true, pan: 0 });
  playFootfall({ ...step, local: true, pan: 0 });
  expect(output.sources).toHaveLength(4);
  output.sources[1].stop();
  playFootfall(step);
  expect(output.sources).toHaveLength(5);
});

it("respects the music master and suspended context, and reuses audible, distinct material buffers", () => {
  output.master.mute = true;
  playFootfall(step);
  output.master.mute = false;
  output.ctx.state = "suspended";
  playFootfall(step);
  expect(output.sources).toHaveLength(0);
  output.ctx.state = "running";
  playFootfall(step);
  playFootfall(step);
  playFootfall({ ...step, material: "wood" });
  const [stone, same, wood] = output.sources.map(s => s.buffer!);
  expect(stone).toBe(same);
  expect(peak(stone.getChannelData())).toBeGreaterThan(0.015);
  expect(peak(wood.getChannelData())).toBeGreaterThan(0.015);
  expect(wood.getChannelData()).not.toEqual(stone.getChannelData());
});

const peak = (pcm: Float32Array) => Math.max(...pcm.map(Math.abs));

it("rounds off the first milliseconds and fades the sample to silence", () => {
  playFootfall(step);
  playFootfall({ ...step, material: "metal" });
  for (const { buffer } of output.sources) {
    const pcm = buffer!.getChannelData();
    const attack = pcm.slice(0, Math.floor(22050 * 0.004));
    expect(peak(attack)).toBeLessThan(0.008);
    expect(peak(pcm)).toBeGreaterThan(0.015);
    expect(Math.abs(pcm[pcm.length - 1])).toBe(0);
  }
});

it("loads the plaza recordings once and rotates takes without changing other footsteps", async () => {
  const fetchTake = vi.fn(async () => new Response(new ArrayBuffer(4)));
  vi.stubGlobal("fetch", fetchTake);
  const plaza = { ...step, local: true, plaza: true };
  try {
    playFootfall(plaza);
    expect(output.sources).toHaveLength(0);
    await preloadPlazaFootfalls();
    expect(fetchTake.mock.calls).toEqual(
      ["L1", "R1", "L2", "R2"].map(take => [`/audio/footsteps/stone-${take}.wav`]),
    );
    const played = [];
    for (let i = 0; i < 5; i++) {
      playFootfall(plaza);
      played.push(output.sources[i].buffer);
      output.sources[i].stop();
    }
    expect(new Set(played.slice(0, 4)).size).toBe(4);
    expect(played[4]).toBe(played[0]);
    playFootfall({ ...plaza, landing: true });
    expect(played).not.toContain(output.sources[5].buffer);
    expect(fetchTake).toHaveBeenCalledTimes(4);
  } finally {
    vi.unstubAllGlobals();
  }
});
