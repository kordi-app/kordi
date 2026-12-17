import { expect, it, vi } from "vitest";
import { createSession } from "./session";

it("uses account stock only after a successful receipt and rejects double taps", async () => {
  const consume = vi.fn(async () => true);
  const session = createSession(consume);
  session.enable(true);
  session.press("health");
  session.setStock({ health: 2, focus: 1, version: 4 });
  session.press("health");
  expect(consume).not.toHaveBeenCalled();
  session.fight.hp = 36;
  const pending = session.press("health");
  session.press("health");
  expect(consume).toHaveBeenCalledTimes(1);
  expect(consume).toHaveBeenCalledWith("health", 4);
  expect(session.fight.hp).toBe(36);
  session.setStock({ health: 1, focus: 1, version: 5 });
  await pending;
  expect(session.stats.get()).toMatchObject({ hp: 76, health: 1, drinking: false });
  session.fight.fp = 5;
  consume.mockResolvedValueOnce(false);
  await session.press("focus");
  expect(consume).toHaveBeenCalledWith("focus", 5);
  expect(session.stats.get()).toMatchObject({ fp: 5, focus: 1, failed: true });
});

it("starts without free stock and ignores potion input when paused, empty or down", () => {
  const consume = vi.fn(async () => true);
  const session = createSession(consume);
  session.fight.hp = 40;
  session.enable(true);
  session.press("health");
  session.setStock({ health: 1, focus: 1, version: 1 });
  session.enable(false);
  session.press("health");
  session.enable(true);
  session.fight.down = 1;
  session.press("health");
  expect(consume).not.toHaveBeenCalled();
});
