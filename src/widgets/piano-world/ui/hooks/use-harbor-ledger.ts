"use client";

import { useEffect, useState } from "react";
import type { FishingLedger } from "../../lib/neon-fishing";
import { subscribeHarbor } from "../../lib/neon-fishing-store";
import { selectWorldHarbor } from "../../lib/world-harbor-view";

function useHarborSnapshot<T>(owner: string, select: (ledger: FishingLedger | null, previous?: T) => T) {
  const [snapshot, setSnapshot] = useState<{ owner: string; ledger: T } | null>(null);
  useEffect(() => subscribeHarbor(owner, (ledger) => {
    setSnapshot((previous) => {
      const sameOwner = previous?.owner === owner;
      const next = select(ledger, sameOwner ? previous.ledger : undefined);
      return sameOwner && Object.is(previous.ledger, next) ? previous : { owner, ledger: next };
    });
  }), [owner, select]);
  return snapshot?.owner === owner ? snapshot : null;
}

const entireLedger = (ledger: FishingLedger | null) => ledger;
export const useHarborLedger = (owner: string) => useHarborSnapshot(owner, entireLedger);
export const useWorldHarbor = (owner: string) => useHarborSnapshot(owner, selectWorldHarbor)?.ledger;
