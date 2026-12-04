"use client";

import { useEffect, useState } from "react";
import type { FishingLedger } from "../../lib/neon-fishing";
import { subscribeHarbor } from "../../lib/neon-fishing-store";

export function useHarborLedger(owner: string) {
  const [snapshot, setSnapshot] = useState<{ owner: string; ledger: FishingLedger | null } | null>(null);
  useEffect(() => subscribeHarbor(owner, (ledger) => setSnapshot({ owner, ledger })), [owner]);
  return snapshot?.owner === owner ? snapshot : null;
}
