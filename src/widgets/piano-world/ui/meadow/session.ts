import { createSwordPose } from "./sword-motion";
import { createDamageNumbers } from "./damage-numbers";
import { createValueStore } from "@/shared/lib/react/value-store";
import type { Potion, PotionStock } from "../../lib/neon-fishing";
import { restorePotion, createHunt, type Hunt, type Action } from "../../engine/meadow-hunt";

function read(h: Hunt, drinking = false, failed = false) {
  return {
    drinking,
    failed,
    maxHp: h.limits.hp,
    maxFp: h.limits.fp,
    hp: h.hp,
    fp: Math.floor(h.fp),
    health: h.health,
    focus: h.focus,
    wait: Math.ceil(h.cooldown),
    down: !!h.down,
  };
}

export function createSession(consume?: (item: Potion, version: number) => Promise<boolean>) {
  const fight = createHunt();
  const pose = createSwordPose();
  const damage = createDamageNumbers();
  const stats = createValueStore(read(fight));
  let active = false;
  let version = 0;
  let drinking = false;
  let failed = false;
  async function drink(item: Potion) {
    const bar = item === "health" ? "hp" : "fp";
    if (!consume || drinking || !fight[item] || fight[bar] >= fight.limits[bar]) return;
    drinking = true;
    failed = false;
    stats.set(read(fight, drinking));
    try {
      // The account feed supplies the authoritative new counts before the receipt.
      if (await consume(item, version)) restorePotion(fight, item);
      else failed = true;
    } catch {
      failed = true;
    } finally {
      drinking = false;
      stats.set(read(fight, drinking, failed));
    }
  }
  function clear() {
    fight.buffer = null;
    fight.held = false;
  }
  return {
    fight,
    damage,
    stats,
    clear,
    setStock(stock: PotionStock | undefined) {
      fight.health = stock?.health ?? 0;
      fight.focus = stock?.focus ?? 0;
      version = stock?.version ?? 0;
    },
    get active() {
      return active;
    },
    enable(on: boolean) {
      active = on;
      if (!on) clear();
    },
    press(action: Action, hold = false) {
      if (!active || fight.down) return;
      if (action === "health" || action === "focus") {
        return drink(action);
      }
      fight.buffer = action;
      if (hold && action === "cut") fight.held = true;
    },
    release() {
      fight.held = false;
    },
    pose,
    steer(heading: number | null) {
      // The world has now applied last frame's turn to the avatar root.
      pose.turn = 0;
      fight.intent = heading;
    },
    publish() {
      const old = stats.get();
      if (
        old.maxHp !== fight.limits.hp ||
        old.maxFp !== fight.limits.fp ||
        old.hp !== fight.hp ||
        old.fp !== Math.floor(fight.fp) ||
        old.health !== fight.health ||
        old.focus !== fight.focus ||
        old.wait !== Math.ceil(fight.cooldown) ||
        old.down !== !!fight.down
      )
        stats.set(read(fight, drinking, failed));
    },
  };
}
export type Session = ReturnType<typeof createSession>;
