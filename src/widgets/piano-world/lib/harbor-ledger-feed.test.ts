import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createHarborFeed } from "./harbor-ledger-feed";
import { emptyFishingLedger, type FishingChange } from "./neon-fishing";

const response = (coins: number): FishingChange => ({ ledger: { ...emptyFishingLedger(), coins }, receipt: null });
const buy = { type: "upgrade" } as const;

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("BroadcastChannel", undefined);
});
afterEach(() => vi.unstubAllGlobals());

function simulatePeer() {
  let receive: (event: { data: string }) => void = () => {};
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      set onmessage(callback: typeof receive) {
        receive = callback;
      }
      close() {}
      postMessage() {}
    },
  );
  return (owner: string) => receive({ data: owner });
}

it("a timed write bypasses a pending read; late data or an old error cannot replace the commit", async () => {
  for (const failRead of [false, true]) {
    const slow = Promise.withResolvers<FishingChange>();
    const persist = vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValueOnce(response(2));
    const feed = createHarborFeed(persist)("guest");
    const listener = vi.fn();
    const stop = feed.subscribe(listener);
    const oldRead = feed.load();
    const mutation = feed.mutate(buy);
    expect(persist).toHaveBeenCalledTimes(2);
    await mutation;
    if (failRead) slow.reject(Error("old read failed"));
    else slow.resolve(response(1));
    expect((await oldRead).ledger.coins).toBe(2);
    expect(listener.mock.calls.map(([ledger]) => ledger?.coins)).toEqual([2]);
    expect(persist).toHaveBeenCalledTimes(2);
    stop();
  }
});

it("orders writes for the same owner, recovers from a failed write, and does not block another owner", async () => {
  const first = Promise.withResolvers<FishingChange>();
  const persist = vi
    .fn()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(response(90))
    .mockResolvedValueOnce(response(2));
  const feed = createHarborFeed(persist);
  const a = feed("member:1").mutate(buy);
  const b = feed("member:1").mutate({ type: "sell" });
  const c = feed("member:2").load();
  expect(persist.mock.calls.map(([owner]) => owner)).toEqual(["member:1", "member:2"]);
  expect((await c).ledger.coins).toBe(90);
  first.reject(Error("failed"));
  await expect(a).rejects.toThrow("failed");
  expect((await b).ledger.coins).toBe(2);
  expect(persist.mock.calls[2]).toEqual(["member:1", { type: "sell" }]);
});

it("refreshes after an overlapping foreign commit and never publishes the ambiguous POST snapshot", async () => {
  const notify = simulatePeer();
  const pending = Promise.withResolvers<FishingChange>();
  const persist = vi
    .fn()
    .mockResolvedValueOnce(response(1))
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(response(3));
  const feed = createHarborFeed(persist)("member:1");
  const listener = vi.fn();
  const stop = feed.subscribe(listener);
  await feed.load();
  const command = feed.mutate(buy);
  const reading = feed.load();
  notify("member:2");
  notify("member:1");
  notify("member:1");
  pending.resolve({ ...response(2), receipt: { type: "caught", fish: "smelt" } });
  const result = await command;
  expect(result.receipt).toEqual({ type: "caught", fish: "smelt" });
  expect(result.ledger.coins).toBe(3);
  expect((await reading).ledger.coins).toBe(3);
  expect(persist).toHaveBeenCalledTimes(3);
  expect(listener.mock.calls.map(([ledger]) => ledger.coins)).toEqual([1, 3]);
  stop();
});

it("retries a failed read, releases the snapshot on last unsubscribe, and isolates the next owner", async () => {
  const persist = vi
    .fn()
    .mockRejectedValueOnce(Error("unavailable"))
    .mockResolvedValueOnce(response(6))
    .mockResolvedValueOnce(response(8))
    .mockResolvedValueOnce(response(10));
  const feed = createHarborFeed(persist);
  const listener = vi.fn(),
    next = vi.fn();
  const stop = feed("guest").subscribe(listener);
  await expect(feed("guest").load()).rejects.toThrow("unavailable");
  expect(listener).toHaveBeenLastCalledWith(null);
  await feed("guest").load();
  stop();
  const stopNext = feed("member:7").subscribe(next);
  await feed("member:7").load();
  expect(next.mock.calls.map(([ledger]) => ledger.coins)).toEqual([8]);
  expect(listener.mock.calls.map(([ledger]) => ledger?.coins)).toEqual([undefined, 6]);
  expect((await feed("guest").load()).ledger.coins).toBe(10);
  stopNext();
});

it.each(["focus", "reopen"])("recovers from a shared initial failure on %s", async (retry) => {
  const persist = vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce(response(9));
  const feed = createHarborFeed(persist)("guest");
  const world = vi.fn(),
    panel = vi.fn();
  const stop = feed.subscribe(world);
  await expect(feed.load()).rejects.toThrow("offline");
  expect(world).toHaveBeenLastCalledWith(null);
  const close = retry === "reopen" ? feed.subscribe(panel) : undefined;
  if (retry === "focus") window.dispatchEvent(new Event("focus"));
  await feed.load();
  expect(world.mock.lastCall?.[0].coins).toBe(9);
  if (close) expect(panel.mock.calls.map(([ledger]) => ledger?.coins)).toEqual([undefined, 9]);
  expect(persist).toHaveBeenCalledTimes(2);
  close?.();
  stop();
});

it("a verified retry can recover unknown state without replaying a successful command or losing its receipt", async () => {
  const notify = simulatePeer();
  const first = Promise.withResolvers<FishingChange>();
  const persist = vi
    .fn()
    .mockResolvedValueOnce(response(1))
    .mockReturnValueOnce(first.promise)
    .mockRejectedValueOnce(Error("verification unavailable"))
    .mockResolvedValueOnce(response(3));
  const feed = createHarborFeed(persist)("guest");
  const observer = vi.fn();
  const close = feed.subscribe(observer);
  await feed.load();
  const command = feed.mutate(buy);
  notify("guest");
  first.resolve({ ...response(2), receipt: { type: "bought" } });
  expect((await command).receipt).toEqual({ type: "bought" });
  expect(observer).toHaveBeenLastCalledWith(null);
  expect((await feed.load()).ledger.coins).toBe(3);
  expect(persist.mock.calls.filter((args) => args[1])).toHaveLength(1);
  close();
});

it("a foreign commit supersedes an ongoing GET even when its stale response arrives last", async () => {
  const notify = simulatePeer();
  const outdated = Promise.withResolvers<FishingChange>();
  const persist = vi.fn().mockReturnValueOnce(outdated.promise).mockResolvedValueOnce(response(3));
  const feed = createHarborFeed(persist)("guest");
  const listener = vi.fn();
  const stop = feed.subscribe(listener);
  const firstRead = feed.load();
  notify("guest");
  await feed.load();
  outdated.resolve(response(1));
  expect((await firstRead).ledger.coins).toBe(3);
  expect(listener.mock.calls.map(([ledger]) => ledger.coins)).toEqual([3]);
  stop();
});

it("recovers a failed write during a peer commit before processing the next queued command", async () => {
  const notify = simulatePeer();
  const first = Promise.withResolvers<FishingChange>();
  const persist = vi
    .fn()
    .mockResolvedValueOnce(response(1))
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(response(2))
    .mockResolvedValueOnce({ ...response(3), receipt: { type: "sold", coins: 1 } });
  const feed = createHarborFeed(persist)("guest");
  const watcher = vi.fn();
  const close = feed.subscribe(watcher);
  await feed.load();
  const failed = feed.mutate(buy);
  const queued = feed.mutate({ type: "sell" });
  notify("guest");
  first.reject(Error("lost response"));
  await expect(failed).rejects.toThrow("lost response");
  expect((await queued).receipt).toEqual({ type: "sold", coins: 1 });
  expect(watcher.mock.calls.map(([ledger]) => ledger.coins)).toEqual([1, 2, 3]);
  expect(persist.mock.calls.map((args) => args[1]?.type ?? "read")).toEqual(["read", "upgrade", "read", "sell"]);
  close();
});

it("replaces an older in-flight wallet read after village respawn", async () => {
  const slow = Promise.withResolvers<FishingChange>();
  const persist = vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValueOnce(response(0));
  const feed = createHarborFeed(persist)("member:1");
  const listener = vi.fn();
  const stop = feed.subscribe(listener);
  const pending = feed.load();
  feed.refreshAfterCommit();
  slow.resolve(response(10000));
  expect((await pending).ledger.coins).toBe(0);
  expect(listener.mock.calls.map(([ledger]) => ledger?.coins)).toEqual([0]);
  stop();
});
