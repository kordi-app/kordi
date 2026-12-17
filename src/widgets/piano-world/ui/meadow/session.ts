import { createSwordPose } from "./sword-motion";
import { createDamageNumbers } from "./damage-numbers";
import { createValueStore } from "@/shared/lib/react/value-store";
import type { Potion, PotionStock } from "../../lib/neon-fishing";
import { restorePotion, createHunt, hunter, type Hunt, type Action } from "../../engine/meadow-hunt";

type AttackInput = "keyboard" | number;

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
    down: !!h.down,
  };
}

export function createSession(consume?: (item: Potion, version: number) => Promise<boolean>) {
  const fight = createHunt();
  const pose = createSwordPose();
  const damage = createDamageNumbers();
  const stats = createValueStore(read(fight));
  const heldCuts = new Set<AttackInput>();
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
    heldCuts.clear();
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
    press(action: Action, input?: AttackInput) {
      if (!active || fight.down) return;
      if (action === "health" || action === "focus") {
        return drink(action);
      }
      // Match the disabled HUD button. An unaffordable shortcut must not
      // displace a basic cut already waiting for the current swing to finish.
      if (action === "chord" && fight.fp < hunter.skillCost) return;
      fight.buffer = action;
      if (action === "cut" && input !== undefined) {
        heldCuts.add(input);
        fight.held = true;
      }
    },
    release(input: AttackInput) {
      heldCuts.delete(input);
      if (!heldCuts.size) fight.held = false;
    },
    pose,
    steer(heading: number | null) {
      // The world has now applied last frame's turn to the avatar root.
      pose.turn = 0;
      fight.intent = heading;
    },
    publish() {
      const old = stats.get();
      if (fight.down && !old.down) clear();
      if (
        old.maxHp !== fight.limits.hp ||
        old.maxFp !== fight.limits.fp ||
        old.hp !== fight.hp ||
        old.fp !== Math.floor(fight.fp) ||
        old.health !== fight.health ||
        old.focus !== fight.focus ||
        old.down !== !!fight.down
      )
        stats.set(read(fight, drinking, failed));
    },
  };
}
export type Session = ReturnType<typeof createSession>;
