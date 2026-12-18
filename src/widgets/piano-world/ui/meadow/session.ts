import { createWaterShot } from "./water-shot";
import { weaponCosts, type PlayableWeapon } from "@/entities/character/catalog";
import { createSwordPose } from "./sword-motion";
import { createDamageNumbers } from "./damage-numbers";
import { createValueStore } from "@/shared/lib/react/value-store";
import type { Potion, PotionStock } from "../../lib/neon-fishing";
import type { HuntingField } from "../../engine/hunting-field";
import { restorePotion, reviveHere, createHunt, fallTime, type Hunt, type Action } from "../../engine/meadow-hunt";

type AttackInput = "keyboard" | "mouse" | number;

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
    costs: h.costs,
    down: !!h.down,
    chooseRevival: h.down >= fallTime,
    revival: h.revival,
  };
}

export function createSession(
  consume?: (item: Potion, version: number) => Promise<boolean>,
  field: HuntingField = "meadow",
  onFall?: () => void,
) {
  const fight = createHunt({ field });
  const pose = createSwordPose();
  const water = createWaterShot();
  const damage = createDamageNumbers();
  const stats = createValueStore(read(fight));
  const heldCuts = new Set<AttackInput>();
  let active = false;
  let version = 0;
  let drinking = false;
  let failed = false;
  async function drink(item: Potion) {
    const revival = item === "revival";
    const bar = item === "health" ? "hp" : "fp";
    if (!consume || drinking || !fight[item]) return;
    if (revival ? fight.down < fallTime : fight.down || fight[bar] >= fight.limits[bar]) return;
    drinking = true;
    failed = false;
    stats.set(read(fight, drinking));
    try {
      // The account feed supplies the authoritative new counts before the receipt.
      if (await consume(item, version)) {
        if (item === "revival") reviveHere(fight);
        else restorePotion(fight, item);
      } else failed = true;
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
    water,
    damage,
    stats,
    clear,
    equip(weapon: PlayableWeapon) {
      fight.attackSpeed = weapon.speed;
      if (fight.costs.cut === weapon.lightFp && fight.costs.chord === weapon.heavyFp) return;
      fight.costs = weaponCosts(weapon);
      stats.set(read(fight, drinking, failed));
    },
    setStock(stock: PotionStock | undefined) {
      fight.revival = stock?.revival ?? 0;
      fight.health = stock?.health ?? 0;
      fight.focus = stock?.focus ?? 0;
      version = stock?.version ?? 0;
    },
    revive() {
      if (active) return drink("revival");
    },
    get active() {
      return active;
    },
    enable(on: boolean) {
      active = on;
      water.paused = !on;
      if (!on) clear();
    },
    press(action: Action, input?: AttackInput) {
      if (!active || fight.down) return;
      if (action === "health" || action === "focus") {
        return drink(action);
      }
      // Match the disabled HUD button. An unaffordable shortcut must not
      // displace a basic cut already waiting for the current swing to finish.
      if (fight.fp < fight.costs[action]) return;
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
      if (fight.down && !old.down) {
        onFall?.();
        clear();
        failed = false;
      }
      if (
        old.revival !== fight.revival || old.chooseRevival !== (fight.down >= fallTime) ||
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

/** A gate starts a new encounter without refilling the hunter's HP or FP. */
export function carryVitals(previous: Session, next: Session) {
  const { limits, hp, fp, recover } = previous.fight;
  Object.assign(next.fight, { limits, hp, fp, recover });
  next.publish();
}
