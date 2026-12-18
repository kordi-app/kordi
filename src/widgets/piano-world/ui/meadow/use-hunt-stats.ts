"use client";

import type { HuntingField } from "../../engine/hunting-field";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { PlayableWeapon } from "@/entities/character/catalog";
import { applyStats } from "../../engine/meadow-hunt";
import { fishingTransaction, subscribeHarbor } from "../../lib/neon-fishing-store";
import type { HuntRecovery } from "./hunt-recovery";
import { carryVitals, createSession, type Session } from "./session";

export function createMemberSession(owner: string, field: HuntingField, recovery: HuntRecovery) {
  return createSession(async (item, potionVersion) => {
    const consume = async (id?: string) => {
      const result = await fishingTransaction(owner, { type: "usePotion", item, potionVersion, id });
      return result.receipt?.type === "potionUsed";
    };
    return item === "revival" ? recovery.useStone(consume) : consume();
  }, field, recovery.fall);
}

// A wallet update must never recreate the encounter or restore used potions.
export function useHuntStats(owner: string, session?: Session, weapon?: PlayableWeapon) {
  // A trail crossing changes the encounter, but must not heal the player.
  const previous = useRef<Session | undefined>(undefined);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = session;
    if (session && old && old.fight.field !== session.fight.field) carryVitals(old, session);
  }, [session]);
  // The same encounter survives a character refetch or a change of clothing.
  useLayoutEffect(() => {
    if (session && weapon) session.equip(weapon);
  }, [session, weapon]);
  useEffect(() => {
    if (!session) return;
    return subscribeHarbor(owner, (ledger) => {
      session.setStock(ledger?.potions);
      if (ledger?.growth) applyStats(session.fight, ledger.growth.attributes);
      session.publish();
    });
  }, [owner, session]);
}
