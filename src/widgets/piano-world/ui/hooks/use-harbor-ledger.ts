"use client";

import { useEffect, useState } from "react";
import type { FishingLedger } from "../../lib/neon-fishing";
import { fishingTransaction, subscribeHarbor } from "../../lib/neon-fishing-store";

export function useHarborLedger(owner: string) {
  const [snapshot, setSnapshot] = useState<{ owner: string; ledger: FishingLedger | null } | null>(null);
  useEffect(() => {
    let active = true;
    let revision = 0;
    function refresh() {
      const read = ++revision;
      fishingTransaction(owner).then(({ ledger }) => {
        if (active && read === revision) setSnapshot({ owner, ledger });
      }).catch(() => {
        if (active && read === revision) setSnapshot({ owner, ledger: null });
      });
    }
    const unsubscribe = subscribeHarbor(owner, refresh);
    window.addEventListener("focus", refresh);
    refresh();
    return () => { active = false; unsubscribe(); window.removeEventListener("focus", refresh); };
  }, [owner]);
  return snapshot?.owner === owner ? snapshot : null;
}
