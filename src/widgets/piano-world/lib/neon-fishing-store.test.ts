import ky from "ky";
import { afterEach, expect, it, vi } from "vitest";
import { castBlocksNewLine, emptyFishingLedger } from "./neon-fishing";
import { fishingTransaction, subscribeHarbor } from "./neon-fishing-store";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/shared/api", () => ({ bffClient: api }));
vi.mock("@/entities/character", () => ({ EMPTY_TAILOR_LOOK: { garment: null, headwear: null, trinket: null } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const id = "cast-timing";
const owner = "member:12";

/** The server clock is independent. Its only timing input from the browser is the instant a packet arrives. */
function link({ up = 300, down = 300, skew = 90000, work = 0, legacy = false, window = 1800, retryDelay = 0, proxyWait = 0 } = {}) {
  let elapsed = 0;
  const serverEpoch = 500000;
  const ledger = emptyFishingLedger();
  vi.spyOn(Date, "now").mockImplementation(() => serverEpoch + elapsed + skew);
  vi.stubGlobal("performance", { now: () => elapsed });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("BroadcastChannel", undefined);

  function response(command?: { type: string }) {
    elapsed += up + (command?.type === "reel" || command?.type === "claimTourney" ? 0 : proxyWait);
    const receivedAt = serverEpoch + elapsed;
    elapsed += work;
    const serverTime = serverEpoch + elapsed;
    let receipt = null;
    if (command?.type === "cast") {
      const bite = serverTime + 2100;
      ledger.cast = { site: "north", id, bite, end: bite + window };
      receipt = { type: "cast" };
    } else if (command?.type === "reel" && ledger.cast) {
      const judgeAt = legacy ? serverTime : receivedAt;
      receipt = { type: judgeAt < ledger.cast.bite ? "early" : judgeAt > ledger.cast.end ? "late" : "caught" };
      ledger.cast = null;
    } else if (command?.type === "startTourney") {
      ledger.tourney = { end: serverTime + 180_000, site: "north", count: 3, day: 0 };
      receipt = { type: "tourneyStarted" };
    } else if (command?.type === "claimTourney" && ledger.tourney) {
      receipt = { type: receivedAt < ledger.tourney.end ? "stale" : "tourneyReward" };
    }
    elapsed += down;
    return { json: async () => ({ ledger, receipt, serverTime, ...(legacy ? {} : { receivedAt }) }) };
  }
  api.get.mockImplementation((_path, options) => {
    options.hooks.beforeRequest[0]();
    if (retryDelay) {
      elapsed += retryDelay;
      options.hooks.beforeRequest[0]();
    }
    return response();
  });
  api.post.mockImplementation((_path, { json }) => response(json));
  return {
    cast: () => fishingTransaction(owner, { type: "cast", site: "north", id, at: Date.now(), fishRoll: 0, waitRoll: 0 }),
    startRound: () => fishingTransaction(owner, { type: "startTourney", site: "north", at: Date.now() }),
    claimRound: (localTime: number) => {
      elapsed = localTime - serverEpoch - skew;
      return fishingTransaction(owner, { type: "claimTourney", at: Date.now() });
    },
    refresh: () => fishingTransaction(owner),
    reel: (localTime: number) => {
      elapsed = localTime - serverEpoch - skew;
      return fishingTransaction(owner, { type: "reel", site: "north", id, at: Date.now() });
    },
    advance: (ms: number) => { elapsed += ms; },
  };
}

it.each([
  { up: 300, down: 300, skew: 90000, window: 1800 },
  { up: 90, down: 370, skew: -600000, window: 3200 },
  { up: 300, down: 300, skew: 0, work: 480, window: 1800 },
  { up: 300, down: 300, skew: -30000, legacy: true, window: 1800 },
])("a click 200ms before the displayed deadline reaches the server in time (%j)", async (path) => {
  const transport = link(path);
  const cast = (await transport.cast()).ledger.cast!;
  expect(cast.end - cast.bite).toBeGreaterThan(200);
  expect(cast.end - cast.bite).toBeLessThan(path.window);
  const { receipt } = await transport.reel(cast.end - 200);
  expect(receipt?.type).toBe("caught");
  expect(api.post).toHaveBeenLastCalledWith("harbor/me", {
    json: { type: "reel", id, site: "north" }, retry: 0,
  });
});

it.each([
  ["bite", -601, "early"], ["bite", 0, "caught"], ["end", 0, "caught"], ["end", 1, "late"],
] as const)("restored cast at %s %+ims gets %s", async (edge, delta, expected) => {
  const transport = link({ work: 225 });
  const original = (await transport.cast()).ledger.cast!;
  transport.advance(130);
  const restored = (await transport.refresh()).ledger.cast!;
  expect(restored).toEqual(original);
  expect((await transport.reel(restored[edge] + delta)).receipt?.type).toBe(expected);
});


it("a failed GET and retry backoff do not shift the restored cast deadline", async () => {
  const transport = link({ retryDelay: 1800 });
  const issued = (await transport.cast()).ledger.cast!;
  const restored = (await transport.refresh()).ledger.cast!;
  expect(restored).toEqual(issued);
  expect((await transport.reel(restored.end - 200)).receipt?.type).toBe("caught");
});

it("a long token renewal inside a single request does not move a new cast seconds into the past", async () => {
  const transport = link({ proxyWait: 5300 });
  const cast = (await transport.cast()).ledger.cast!;
  expect(cast.bite - Date.now()).toBeGreaterThan(1000);
  expect((await transport.reel(cast.end - 200)).receipt?.type).toBe("caught");
});

it("an unusually slow cast must not announce a bite before a fast reel would count", async () => {
  const transport = link({ up: 12, down: 18, proxyWait: 500, window: 1100 });
  const cast = (await transport.cast()).ledger.cast!;
  expect(cast.end - cast.bite).toBeGreaterThan(500);
  expect((await transport.reel(cast.bite)).receipt?.type).toBe("caught");
});

it("holds the old line until its safe replacement time, not the earlier reel deadline", async () => {
  const cast = (await link({ up: 12, down: 18, proxyWait: 500 }).cast()).ledger.cast!;
  expect(cast.recastAfter).toBeGreaterThan(cast.end);
  expect(castBlocksNewLine(cast, cast.end + 1)).toBe(true);
  expect(castBlocksNewLine(cast, cast.recastAfter! + 1)).toBe(false);
});

it("reports the challenge finished only once a fast claim will reach the server on time", async () => {
  const transport = link({ up: 12, down: 18, proxyWait: 500 });
  const round = (await transport.startRound()).ledger.tourney!;
  expect((await transport.claimRound(round.end)).receipt?.type).toBe("tourneyReward");
});

it("the world, inventory and fishing panel share one member GET and the committed POST ledger", async () => {
  const transport = link();
  const scene = vi.fn(), inventory = vi.fn(), panel = vi.fn();
  const stopScene = subscribeHarbor(owner, scene);
  const stopInventory = subscribeHarbor(owner, inventory);
  try {
    await transport.refresh();
    const stopPanel = subscribeHarbor(owner, panel);
    try {
      expect(api.get).toHaveBeenCalledTimes(1);
      expect(panel.mock.lastCall?.[0]).toBe(scene.mock.lastCall?.[0]);
      const change = await transport.cast();
      for (const subscriber of [scene, inventory, panel]) expect(subscriber.mock.lastCall?.[0]).toBe(change.ledger);
      expect(api.post).toHaveBeenCalledTimes(1);
      expect(api.get).toHaveBeenCalledTimes(1);
      window.dispatchEvent(new Event("focus"));
      await transport.refresh();
      expect(api.get).toHaveBeenCalledTimes(2);
    } finally { stopPanel(); }
  } finally { stopScene(); stopInventory(); }
});

it("does not open a browser ledger when a member wallet is unavailable", async () => {
  const open = vi.fn();
  vi.stubGlobal("indexedDB", { open });
  vi.stubGlobal("BroadcastChannel", undefined);
  api.get.mockImplementationOnce(() => ky.get("https://wallet.invalid", {
    retry: 0, fetch: async () => new Response(null, { status: 404 }),
  }));
  await expect(fishingTransaction(owner)).rejects.toMatchObject({ response: { status: 404 } });
  expect(open).not.toHaveBeenCalled();
});

it("sends a withdrawal without a client timestamp even when it will arrive inside the bite", async () => {
  const transport = link({ up: 180, down: 120 });
  const line = (await transport.cast()).ledger.cast!;
  transport.advance(line.bite - Date.now() - 1);
  await fishingTransaction(owner, { type: "retract", site: "north", id, at: Date.now() });
  expect(api.post).toHaveBeenLastCalledWith("harbor/me", {
    json: { type: "retract", id, site: "north" }, retry: 0,
  });
});
