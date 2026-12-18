"use client";

import { useEffect, useLayoutEffect } from "react";
import type { PlayableWeapon } from "@/entities/character/catalog";
import { applyStats } from "../../engine/meadow-hunt";
import { fishingTransaction, subscribeHarbor } from "../../lib/neon-fishing-store";
import { createSession, type Session } from "./session";

export function createMemberSession(owner: string) {
  return createSession(async (item, potionVersion) => {
    const result = await fishingTransaction(owner, { type: "usePotion", item, potionVersion });
    return result.receipt?.type === "potionUsed";
  });
}

// A wallet update must never recreate the encounter or restore used potions.
export function useHuntStats(owner: string, session?: Session, weapon?: PlayableWeapon) {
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
