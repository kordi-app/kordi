import { expect, it, vi } from "vitest";
import { starterSword } from "@/entities/character/catalog";
import { carryVitals, createSession } from "./session";
import { stepHunt } from "../../engine/meadow-hunt";

it("does not lose the next quick tap when K is pressed with insufficient FP", () => {
  const session = createSession();
  session.enable(true);
  const h = session.fight;
  h.fp = 4;
  const tick = () => stepHunt(h, .01, { x: 0, y: 0, z: 28 }, 0, false);
  session.press("cut");
  tick();
  session.press("cut", "keyboard");
  session.release("keyboard");
  session.press("chord", "keyboard");
  for (let i = 0; i < 40; i++) tick();
  expect(h.swing?.stage).toBe(1);
  expect(h.held).toBe(false);
});

it("keeps each attack held until its own release and clears all inputs on pause or defeat", () => {
  const session = createSession();
  const h = session.fight;
  session.enable(true);
  session.press("cut", "keyboard");
  session.press("cut", 1);
  session.release(1);
  expect(h.held).toBe(true);
  session.enable(false);
  expect(h.held).toBe(false);
  expect(h.buffer).toBeNull();
  session.enable(true);
  session.press("cut", 2);
  session.release(2);
  expect(h.held).toBe(false);
  session.press("cut", 3);
  h.down = 1;
  session.publish();
  h.down = 0;
  session.press("cut", "keyboard");
  session.release("keyboard");
  expect(h.held).toBe(false);
});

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

it("only offers revival after the fall, retries on failure and consumes one stone for full recovery", async () => {
  const consume = vi.fn(async () => true);
  const session = createSession(consume);
  session.enable(true);
  const h = session.fight;
  h.hp = h.fp = 0;
  h.down = .1;
  session.setStock({ health: 2, focus: 1, revival: 1, version: 8 });
  session.publish();
  await session.revive();
  expect(session.stats.get().chooseRevival).toBe(false);
  h.down = 1;
  session.setStock({ health: 2, focus: 1, version: 9 });
  session.publish();
  await session.revive();
  expect(consume).not.toHaveBeenCalled();
  session.setStock({ health: 2, focus: 1, revival: 1, version: 10 });
  consume.mockRejectedValueOnce(new Error("offline"));
  await session.revive();
  expect(session.stats.get()).toMatchObject({ chooseRevival: true, failed: true, hp: 0, revival: 1 });
  const pending = session.revive();
  await session.revive();
  expect(consume).toHaveBeenLastCalledWith("revival", 10);
  expect(consume).toHaveBeenCalledTimes(2);
  session.setStock({ health: 2, focus: 1, revival: 0, version: 11 });
  await pending;
  session.publish();
  expect(session.stats.get()).toMatchObject({
    hp: h.limits.hp, fp: h.limits.fp, down: false, failed: false, revival: 0, health: 2, focus: 1,
  });
  expect(h.invulnerable).toBeGreaterThan(0);
});

it("uses the account's attack speed and FP costs without resetting an ongoing fight", () => {
  const session = createSession();
  session.enable(true);
  const h = session.fight;
  h.hp = 35;
  h.fp = 6;
  h.recover = 1;
  const weapon = { ...starterSword, speed: "fast", lightFp: 3, heavyFp: 8 } as const;
  session.equip(weapon);
  expect(session.stats.get()).toMatchObject({ hp: 35, fp: 6, costs: { cut: 3, chord: 8 } });
  session.press("chord");
  expect(h.buffer).toBeNull();
  session.press("cut");
  stepHunt(h, .01, { x: 0, y: 0, z: 28 }, 0, false);
  expect(h.fp).toBe(3);
  expect(h.swing?.rate).toBe(1.35);
  const swing = h.swing;
  session.equip({ ...weapon });
  expect(h.swing).toBe(swing);
  expect(h.hp).toBe(35);
  expect(h.fp).toBe(3);
});

it("retains current vitals across the pasture gate but leaves attacks and enemies behind", () => {
  const meadow = createSession();
  const pasture = createSession(undefined, "pasture");
  Object.assign(meadow.fight, { hp: 58, fp: 17, recover: .6, held: true });
  meadow.fight.monsters[0].hp = 0;
  carryVitals(meadow, pasture);
  expect(pasture.fight).toMatchObject({ hp: 58, fp: 17, recover: .6, held: false });
  expect(pasture.fight.monsters[0].species).toBe("bell-lamb");
  expect(pasture.fight.monsters[0]).not.toBe(meadow.fight.monsters[0]);
});
