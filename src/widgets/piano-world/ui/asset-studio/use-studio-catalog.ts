import { useCallback, useEffect, useRef, useState } from "react";
import type { Catalog } from "./library-render";

export function useStudioCatalog(local: boolean, initial?: Catalog, build?: string) {
  const [catalog, setCatalog] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [checkedAt, setCheckedAt] = useState<Date>();
  const [newBuild, setNewBuild] = useState(false);
  const current = useRef(initial);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async (manual = false) => {
    if (initial || pending.current || document.hidden) return;
    const job = new AbortController();
    pending.current = job;
    const timeout = window.setTimeout(() => job.abort(), 10000);
    try {
      const response = await fetch("./studio-catalog.json", { cache: "no-store", signal: job.signal });
      if (!response.ok) throw new Error();
      const next: Catalog = await response.json();
      if (!next.build || !next.revision || !Array.isArray(next.entries)) throw new Error();
      if (pending.current !== job) return;
      setOffline(false);
      if (!local || manual) setCheckedAt(new Date());
      // A code deployment needs a new JS bundle. Never reload over an active export or draft.
      const stale = !local && next.build !== (build ?? current.current?.build ?? next.build);
      setNewBuild(stale);
      if (!current.current || (!stale && next.revision !== current.current.revision)) {
        current.current = next;
        setCatalog(next);
      }
    } catch {
      if (pending.current === job) setOffline(true);
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === job) pending.current = null;
    }
  }, [build, initial, local]);
  useEffect(() => {
    if (initial) return;
    const trigger = () => { void refresh(); };
    const timer = window.setInterval(trigger, local ? 3000 : 60000);
    document.addEventListener("visibilitychange", trigger);
    window.addEventListener("focus", trigger);
    trigger();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", trigger);
      window.removeEventListener("focus", trigger);
      pending.current?.abort();
      pending.current = null;
    };
  }, [initial, local, refresh]);
  return { catalog, offline, newBuild, checkedAt, refresh };
}
