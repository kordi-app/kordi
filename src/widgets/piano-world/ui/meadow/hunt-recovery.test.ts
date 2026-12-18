import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { storageKey } from "@/shared/lib/storage";
import { openHuntRecovery } from "./hunt-recovery";
import { createSession } from "./session";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/shared/api", () => ({ bffClient: api }));
const owner = "member:45";
const marker = storageKey(`world.defeat.${owner}`);
const saved = new Map<string, string>();
const response = (generation: number, down: boolean) => ({ json: async () => ({ generation, down }) });
const offline = { json: async () => { throw new Error("offline"); } };

beforeEach(() => {
  saved.clear();
  api.get.mockReset().mockReturnValue(response(0, false));
  api.post.mockReset().mockReturnValue(response(0, true));
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  } });
});
afterEach(() => vi.unstubAllGlobals());

it.each(["meadow", "pasture"] as const)("persists the first fatal frame in %s before the dialog or server reply", async field => {
  const life = await openHuntRecovery(owner);
  const session = createSession(undefined, field, life.fall);
  session.fight.hp = 0;
  session.fight.down = Number.EPSILON;
  session.publish();
  session.publish();
  expect(session.stats.get().chooseRevival).toBe(false);
  expect(saved.get(marker)).toBe("0");
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith("harbor/me/defeat", expect.objectContaining({
    keepalive: true, json: { generation: 0, event: "FALL" },
  }));
  expect((await openHuntRecovery("member:99")).needsVillage).toBe(false);
  const reopened = await openHuntRecovery(owner);
  expect(reopened.needsVillage).toBe(true);
  api.post.mockReturnValue(response(1, false));
  await reopened.arrivedInVillage();
  await reopened.arrivedInVillage();
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(api.post).toHaveBeenLastCalledWith("harbor/me/defeat", expect.objectContaining({
    json: { generation: 0, event: "RETURN" },
  }));
  expect((await openHuntRecovery(owner)).needsVillage).toBe(false);
});

it("keeps a failed stone pending and records a new life after success", async () => {
  const life = await openHuntRecovery(owner);
  life.fall();
  const debit = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect(await life.useStone(debit)).toBe(false);
  expect(saved.get(marker)).toBe("0");
  expect(await life.useStone(debit)).toBe(true);
  expect(debit).toHaveBeenCalledWith("0");
  await life.arrivedInVillage();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect((await openHuntRecovery(owner)).needsVillage).toBe(false);
  life.fall();
  expect(saved.get(marker)).toBe("1");
});

it("honors server recovery in a fresh browser and ignores old markers after a confirmed stone", async () => {
  api.get.mockReturnValueOnce(response(4, true));
  expect((await openHuntRecovery(owner)).needsVillage).toBe(true);
  saved.set(marker, "4");
  api.get.mockReturnValueOnce(response(5, false));
  expect((await openHuntRecovery(owner)).needsVillage).toBe(false);
});

it("keeps local protection on connection loss and retries before charging a stone", async () => {
  api.post.mockReturnValueOnce(offline).mockReturnValueOnce(offline);
  const life = await openHuntRecovery(owner);
  life.fall();
  api.get.mockReturnValueOnce(offline);
  expect((await openHuntRecovery(owner)).needsVillage).toBe(true);
  const debit = vi.fn();
  await expect(life.useStone(debit)).rejects.toThrow("offline");
  expect(debit).not.toHaveBeenCalled();
  expect(saved.get(marker)).toBe("0");
});

it("rechecks the next life after a lost village receipt instead of spending against a stale fall", async () => {
  const life = await openHuntRecovery(owner);
  life.fall();
  api.post.mockReturnValueOnce(offline);
  await life.arrivedInVillage();
  api.get.mockReturnValueOnce(response(1, false));
  api.post.mockReturnValueOnce(response(1, true));
  life.fall();
  expect(saved.get(marker)).toBe('"unconfirmed"');
  const debit = vi.fn().mockResolvedValue(true);
  expect(await life.useStone(debit)).toBe(true);
  expect(debit).toHaveBeenCalledWith("1");
});

it("refreshes the wallet only after a village return, and pins the life before a lost receipt", async () => {
  const refresh = vi.fn();
  saved.set(marker, '"unconfirmed"');
  api.get.mockReturnValueOnce(response(3, false));
  api.post.mockReturnValueOnce(offline);
  const life = await openHuntRecovery(owner, refresh);
  expect(life.needsVillage).toBe(true);
  expect(refresh).not.toHaveBeenCalled();
  await life.arrivedInVillage();
  expect(refresh).toHaveBeenCalledExactlyOnceWith(owner);
  expect(saved.get(marker)).toBe("3");
  api.get.mockReturnValueOnce(response(4, false));
  const next = await openHuntRecovery(owner, refresh);
  expect(next.needsVillage).toBe(false);
  await next.arrivedInVillage();
  expect(api.post).toHaveBeenCalledTimes(1);
});
