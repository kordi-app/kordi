import { expect, it } from "vitest";
import { CATCH_SHOW_MS, catchPose, rodLineActive, rodPose, type FishingMotion } from "./fishing-motion";

const cast: FishingMotion = {
  castAt: 10000,
  biteAt: 12200,
  endAt: 14000,
  reelAt: 0,
  caught: false,
  distance: 2.875,
  waterY: -0.19,
  reduced: false,
};

it("passes the confirmed catch from line to both hands, holds it, then pockets it", () => {
  const time = 12300;
  const caught: FishingMotion = { ...cast, reelAt: time, caught: true,
    catchGrip: { mouth: [0.6, 0, 0], palmSpan: 0.3, belly: 0.13, clearance: [0.65, 0.24, 0.18], effort: 0.4 } };
  expect(catchPose({ ...caught, caught: false }, time + 1600)).toBeNull();
  expect(catchPose(caught, time)).toMatchObject({ hands: 0, framing: 0 });
  const transfer = catchPose(caught, time + 750)!;
  expect(transfer.hands).toBeGreaterThan(0);
  expect(transfer.hands).toBeLessThan(1);
  const held = catchPose(caught, time + 1600)!;
  expect(held).toMatchObject({ hands: 1, framing: 1, pocket: 0, armWeight: 1, span: 0.3 });
  expect(held.y).toBeGreaterThan(transfer.y);
  expect(catchPose(caught, time + 2500)).toEqual(held);
  expect(catchPose(caught, time + 3140)!.pocket).toBeGreaterThan(0.9);
  expect(catchPose(caught, time + CATCH_SHOW_MS)).toBeNull();
});

it("braces and lifts a heavy catch more slowly without changing when it goes in the bag", () => {
  const reelAt = 12300;
  const grip = { mouth: [0.6, 0, 0] as const, palmSpan: 0.3, belly: 0.13, clearance: [0.65, 0.24, 0.18] as const };
  const light: FishingMotion = { ...cast, reelAt, caught: true, catchGrip: { ...grip, effort: 0 } };
  const heavy: FishingMotion = { ...light, catchGrip: { ...grip, effort: 1 } };
  expect(catchPose(heavy, reelAt + 670)!.brace).toBeGreaterThan(0.95);
  expect(catchPose({ ...heavy, reduced: true }, reelAt + 670)!.brace).toBe(0);
  expect(catchPose(heavy, reelAt + 1000)!.hands).toBeLessThan(catchPose(light, reelAt + 1000)!.hands);
  expect(catchPose(heavy, reelAt + 1600)!.y).toBeLessThan(catchPose(light, reelAt + 1600)!.y);
  expect(catchPose(heavy, reelAt + CATCH_SHOW_MS)).toBeNull();
});

it("lands before the bite and follows the actual bite window", () => {
  expect(rodPose(cast, 10100).progress).toBe(0);
  expect(rodPose(cast, 10500).progress).toBeGreaterThan(0);
  expect(rodPose(cast, 11100).progress).toBe(1);
  expect(rodPose(cast, 12199).biting).toBe(false);
  expect(rodPose(cast, 12200).biting).toBe(true);
  expect(rodPose(cast, 14001).biting).toBe(false);
});

it("an early reel cannot teleport a still-airborne float to the water", () => {
  const early = { ...cast, reelAt: 10400 };
  expect(rodPose(early, 10400).progress).toBeCloseTo(rodPose(cast, 10400).progress);
  expect(rodPose(early, 10800).progress).toBeLessThan(rodPose(early, 10400).progress);
  expect(rodPose(early, 12500).biting).toBe(false);
});

it("reduced motion maintains the line and bite timing while avoiding the rod swing", () => {
  expect(rodPose(cast, 10350, true).lift).toBe(0);
  expect(rodPose(cast, 12200, true).biting).toBe(true);
  const reel = { ...cast, reelAt: 12300, caught: true };
  expect(rodPose(reel, 13000, true).progress).toBe(0);
  expect(rodPose(reel, 13400, true).pulling).toBe(false);
});

it("raises and lowers an idle rod without changing its cast or reel animation", () => {
  const aiming = { ...cast, castAt: 0, aimPitch: 0.18 };
  expect(rodPose(aiming, 10000).pitch).toBeCloseTo(0.59);
  expect(rodPose(aiming, 10000, true).pitch).toBeCloseTo(0.59);
  expect(rodPose({ ...cast, aimPitch: 0.18 }, 10300)).toEqual(rodPose(cast, 10300));
  expect(rodLineActive(cast, 14580)).toBe(true);
  expect(rodLineActive(cast, 14581)).toBe(false);
  expect(rodLineActive({ ...cast, reelAt: 12300 }, 13240)).toBe(false);
});

it("keeps an empty float in the water until the angler reels it in", () => {
  const empty = { ...cast, dry: true, encounter: { outcome: "empty", food: "basic", notice: 3260, arrival: 3260, taps: [] } } as const;
  expect(rodPose(empty, 60000)).toMatchObject({ cast: true, progress: 1, biting: false, nibble: 0 });
  expect(rodPose({ ...empty, reelAt: 60000 }, 60400).pulling).toBe(true);
  expect(rodLineActive({ ...empty, reelAt: 60000 }, 61000)).toBe(false);
});

it("holds the line at the reel input until the catch is resolved", () => {
  const pending = { ...cast, pendingReelAt: cast.endAt };
  expect(rodLineActive(pending, cast.endAt + 2000)).toBe(true);
  const waiting = rodPose(pending, cast.endAt + 2000);
  expect(waiting).toMatchObject({ progress: 1, biting: true, pulling: false });
  expect(waiting.lift).toBeGreaterThan(0);
  expect(waiting.pitch).toBeLessThan(rodPose(cast, cast.endAt).pitch);
  expect(rodPose({ ...pending, pendingReelAt: cast.biteAt - 1 }, cast.biteAt + 100)).toMatchObject({ biting: false });
});

it("leaves a wake only after contact with the water", () => {
  expect(rodPose(cast, 10859).splash).toBe(0);
  expect(rodPose(cast, 10860).splash).toBe(1);
  expect(rodPose(cast, 11080).splash).toBeCloseTo(.5);
  expect(rodPose(cast, 10860, true).splash).toBe(0);
  expect(rodPose({ ...cast, reelAt: 10400 }, 10410).splash).toBe(0);
  expect(rodPose({ ...cast, reelAt: 12300, caught: true }, 12580).splash).toBeCloseTo(.5);
});

it("blends back to idle from a withdrawal or a missed bite", () => {
  for (const reelAt of [10400, 12300]) {
    const reel = { ...cast, reelAt };
    expect(rodPose(reel, reelAt).pitch).toBeCloseTo(rodPose(cast, reelAt).pitch);
    expect(rodPose(reel, reelAt + 939).pitch).toBeCloseTo(rodPose(reel, reelAt + 940).pitch);
  }
  expect(rodPose(cast, 14290).progress).toBeCloseTo(.5);
  expect(rodPose(cast, 14580).progress).toBe(0);
});

it("does not sink the float again when a fast hook is confirmed late", () => {
  for (const delay of [0, 35, 120, 450]) {
    const input = cast.biteAt + delay;
    const strike = rodPose(cast, input);
    const caught = { ...cast, reelInputAt: input, reelAt: input + 650, caught: true };
    expect(strike.depth).toBeLessThanOrEqual(.09);
    expect(rodPose(caught, caught.reelAt).depth).toBeCloseTo(strike.depth);
    expect(rodPose(caught, caught.reelAt + 65).depth).toBeLessThanOrEqual(strike.depth);
    expect(rodPose(caught, caught.reelAt + 140).depth).toBe(0);
  }
});

it("keeps the same throw arc when the server supplies a later start", () => {
  const response = { ...cast, castAt: cast.castAt + 480, tossAt: cast.castAt };
  expect(rodPose(response, 10500).progress).toBeCloseTo(rodPose(cast, 10500).progress);
  expect(rodPose(response, 10860).progress).toBe(1);
  expect(rodPose(response, cast.biteAt - 1).biting).toBe(false);
});

it("casts high at range and skims back before the longer lift", () => {
  const near = { ...cast, distance: 1 };
  const far = { ...cast, distance: 5.5 };
  const short = rodPose(near, 10565), long = rodPose(far, 10565);
  expect(long.height).toBeGreaterThan(short.height);
  expect(long.tilt).toBeGreaterThan(short.tilt);
  for (const line of [near, far]) {
    expect(rodPose(line, 10860)).toMatchObject({ progress: 1, height: 0, tilt: 0 });
    const early = rodPose({ ...line, reelAt: 10565 }, 10565);
    expect(early.height).toBeCloseTo(rodPose(line, 10565).height);
    expect(early.sweep).toBeCloseTo(rodPose(line, 10565).sweep);
  }
  const returning = (state: FishingMotion) => rodPose({ ...state, reelAt: 12300 }, 12600);
  expect(returning(far).progress).toBeGreaterThan(returning(near).progress);
  expect(returning(far).tilt).toBeLessThan(0);
  expect(rodPose(far, 10565, true).height).toBe(0);
});

it("keeps tension until the first mitten takes the load and delays the heavy retrieve", () => {
  const reelAt = 12300;
  const heavy: FishingMotion = { ...cast, caught: true, reelAt, distance: 5.5,
    catchGrip: { mouth: [1.5, 0, 0], palmSpan: .37, belly: .3, clearance: [1.6, .6, .9], effort: 1 } };
  const light = { ...heavy, catchGrip: { ...heavy.catchGrip!, effort: .05 } };
  const pull = rodPose(heavy, reelAt + 220);
  expect(pull.progress).toBe(1);
  const surge = rodPose(heavy, reelAt + 310);
  expect(surge.progress).toBe(1);
  expect(surge.flex).toBeGreaterThan(pull.flex + .15);
  expect(rodPose(heavy, reelAt + 550).progress).toBeLessThan(1);
  expect(pull.flex).toBeGreaterThan(rodPose(light, reelAt + 220).flex);
  expect(rodPose(light, reelAt + 220).progress).toBeLessThan(.9);
  expect(rodPose(heavy, reelAt + 939)).toMatchObject({ progress: 0, flex: 0 });
  expect(rodPose(heavy, reelAt + 220, true).flex).toBe(0);
  for (const state of [light, heavy]) {
    for (let t = 0; t <= 1800; t += 13) {
      const pose = catchPose(state, reelAt + t)!;
      if (!pose.onLine) expect(pose.leftWeight).toBe(1);
      else expect(pose.rodScale).toBe(1);
    }
  }
});

it("varies the strike by specimen even before the fish mesh loads, with no extra input or time", () => {
  const reelAt = 12400;
  const pose = (grams: number, t: number, reduced = false, caught = true) =>
    rodPose({ ...cast, reelAt, caught, sample: { mm: 500, grams } }, reelAt + t, reduced);
  const weights = [20, 950, 7300, 160000];
  const [small, trout, amberjack, shark] = weights.map(grams => pose(grams, 310));
  expect(small.flex).toBeLessThan(trout.flex);
  expect(trout.flex).toBeLessThan(amberjack.flex);
  expect(amberjack.flex).toBeLessThan(shark.flex);
  expect(small.drag).toBe(0);
  expect(trout.drag).toBe(0);
  expect(amberjack.surge).toBeGreaterThan(0);
  expect(shark.surge).toBe(1);
  expect(pose(160000, 110).flex).toBeGreaterThan(pose(160000, 200).flex);
  expect(pose(160000, 310, true)).toMatchObject({ flex: 0, drag: 0, surge: 0, splash: 0 });
  expect(pose(160000, 310, false, false)).toMatchObject({ flex: 0, drag: 0, surge: 0 });
  for (const grams of weights) {
    expect(pose(grams, 939)).toMatchObject({ flex: 0, progress: 0 });
    expect(pose(grams, 940).pulling).toBe(false);
  }
});
