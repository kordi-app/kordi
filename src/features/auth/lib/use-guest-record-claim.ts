"use client";

import { useEffect, useRef, useState } from "react";
import { HTTPError } from "ky";

interface PendingRecord<Snapshot> { id: string; snapshot: Snapshot }

/** Keep the result and its private round ID in this tab while OAuth leaves the site. */
export function useGuestRecordClaim<Snapshot, Result>(
  game: "quiz" | "adventure", isSignedIn: boolean, claim: (id: string) => Promise<Result>,
) {
  const key = `kordi:guest-record:${game}`;
  const [pending, setPending] = useState<PendingRecord<Snapshot> | null>(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as PendingRecord<Snapshot> | null;
      return value && typeof value.id === "string" && value.snapshot ? value : null;
    } catch { return null; }
  });
  const [saved, setSaved] = useState<Result>();
  const [failure, setFailure] = useState<"retry" | "expired">();
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef<{ id: string; attempt: number; request: Promise<Result> } | null>(null);

  useEffect(() => {
    if (!pending || !isSignedIn) return;
    if (inFlight.current?.id !== pending.id || inFlight.current.attempt !== attempt) {
      inFlight.current = { id: pending.id, attempt, request: claim(pending.id) };
    }
    let active = true;
    void inFlight.current.request.then(
      (result) => {
        if (!active) return;
        setSaved(result);
        try { sessionStorage.removeItem(key); } catch { /* the server already saved it */ }
      },
      (error: unknown) => {
        if (!active) return;
        const status = error instanceof HTTPError ? error.response.status : 0;
        setFailure(status === 400 || status === 404 || status === 410 ? "expired" : "retry");
      },
    );
    return () => { active = false; };
  }, [attempt, claim, isSignedIn, key, pending]);

  function remember(record: PendingRecord<Snapshot>) {
    try {
      sessionStorage.setItem(key, JSON.stringify(record));
      return true;
    } catch { return false; }
  }

  function discard() {
    setPending(null);
    setSaved(undefined);
    setFailure(undefined);
    inFlight.current = null;
    try { sessionStorage.removeItem(key); } catch { /* storage is already unavailable */ }
  }

  function retry() {
    setFailure(undefined);
    setAttempt((attempt) => attempt + 1);
  }

  return { pending, remember, saved, failure, discard, retry, saving: Boolean(pending && isSignedIn && !saved && !failure) };
}
