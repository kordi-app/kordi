import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { nextReadingStage, readingFocus, readingLesson, readingStages, type ReadingAttempt, type ReadingCommand, type ReadingStore } from "@kordi/practice/pop-reading";
import type { AccompanimentResult } from "@kordi/practice/accompaniment";
import type { usePianoInput } from "@/features/piano-player";
import { ensureAudioStarted } from "@/shared/lib/audio";
import { Button } from "@/shared/ui/button";
import { PopReadingPlayer, type ReadingTake } from "./pop-reading-player";

export function PopReadingCourse({ store, storageKey, piano, onExit }: {
  store: ReadingStore;
  storageKey: string;
  piano: ReturnType<typeof usePianoInput>;
  onExit: () => void;
}) {
  const t = useTranslations("accompaniment.reading");
  const format = useFormatter();
  const [drillFeedback, setDrillFeedback] = useState<string | null>(null);
  const [records, setRecords] = useState<ReadingAttempt[] | null>(null);
  const [take, setTake] = useState<ReadingTake | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"readError" | "writeError" | "audioError" | null>(null);
  const [unsaved, setUnsaved] = useState<ReadingCommand | null>(null);
  const [reload, setReload] = useState(0);
  const [now, setNow] = useState(Date.now);
  const lock = useRef(false);
  const [beginCommand, setBeginCommand] = useState<ReadingCommand | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const outbox = "kordi:pop-reading:v1:" + storageKey;
  useEffect(() => {
    let active = true;
    store.read().then((rows) => {
      if (!active) return;
      setRecords(rows);
      try {
        const saved = sessionStorage.getItem(outbox);
        if (saved) {
          const pending: ReadingCommand = JSON.parse(saved);
          const existing = rows.find((a) => a.stage === pending.stage);
          if (existing?.results != null) sessionStorage.removeItem(outbox);
          else if (Array.isArray(pending.results) && pending.attemptId) setUnsaved(pending);
        }
      } catch { /* Storage may be disabled. The current take can still be retried. */ }
    }).catch(() => { if (active) setError("readError"); });
    return () => { active = false; };
  }, [store, outbox, reload]);

  const rows = records ?? [];
  const stage = nextReadingStage(rows);
  const reserved = rows.find((a) => a.stage === stage && a.results === null);
  const after = rows.find((a) => a.stage === "after");
  const due = stage === "followup" ? after?.reviewAt : undefined;
  const waiting = due !== undefined && now < due;
  useEffect(() => {
    if (!due || due <= Date.now()) { setNow(Date.now()); return; }
    const timer = window.setTimeout(() => setNow(Date.now()), due - Date.now() + 1);
    return () => window.clearTimeout(timer);
  }, [due]);
  useEffect(() => { if (!take) title.current?.focus({ preventScroll: true }); }, [take]);

  const focus = readingFocus(rows);
  function command(step: ReadingAttempt["stage"], attemptId: string, results: ReadingCommand["results"]): ReadingCommand {
    return { stage: step, attemptId, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", results };
  }

  async function start(step: ReadingAttempt["stage"]) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      try { await ensureAudioStarted(); await piano.startAudio(); }
      catch { setError("audioError"); return; }
      const prior = beginCommand;
      const cmd = prior?.stage === step ? prior : command(step, crypto.randomUUID(), null);
      if (step !== "practice") {
        setBeginCommand(cmd);
        const updated = await store.write(cmd);
        setRecords(updated);
        if (updated.find((r) => r.stage === step)?.results !== null) return;
      }
      setDrillFeedback(null);
      setBeginCommand(null);
      setTake({ stage: step, attemptId: cmd.attemptId, chart: step === "practice" ? focus.stage : step, practiceBar: focus.bar });
    } catch {
      setError("writeError");
      setReload((n) => n + 1);
    } finally { lock.current = false; setBusy(false); }
  }

  async function save(cmd: ReadingCommand) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setUnsaved(cmd);
    try { sessionStorage.setItem(outbox, JSON.stringify(cmd)); } catch { /* The command also lives in memory. */ }
    try {
      const updated = await store.write(cmd);
      setRecords(updated);
      setUnsaved(null);
      try { sessionStorage.removeItem(outbox); } catch { /* Storage may be disabled. */ }
    } catch {
      setError("writeError");
      // A different tab may already have finalized this first take.
      try {
        const latest = await store.read();
        setRecords(latest);
        if (latest.some((r) => r.stage === cmd.stage && r.results !== null)) {
          setUnsaved(null);
          sessionStorage.removeItem(outbox);
        }
      } catch { /* Keep the command for retry. */ }
    } finally { lock.current = false; setBusy(false); }
  }

  function finish(results: readonly AccompanimentResult[]) {
    if (!take) return;
    setTake(null);
    if (take.stage === "practice") {
      if (results.length < 2) return;
      setDrillFeedback(t("drillResult", { change: focus.label, outcome: t(results[1]) }));
    }
    void save(command(take.stage, take.attemptId, [...results]));
  }

  const before = rows.find((a) => a.stage === "before");
  const onTime = (results: AccompanimentResult[]) => results.filter((r) => r === "onTime").length;
  const difference = before?.results?.length === 8 && after?.results?.length === 8
    ? onTime(after.results) - onTime(before.results) : null;
  if (take) return <PopReadingPlayer take={take} piano={piano} onFinish={finish} />;
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6">
      <header className="flex items-center justify-between gap-2">
        <h1 ref={title} tabIndex={-1} className="text-headline-md outline-none">{t("title")}</h1>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onExit}>{t("exit")}</Button>
      </header>
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {records && <ol className="divide-y divide-border border-y border-border">
        {readingStages.map((key) => {
          const attempt = rows.find((r) => r.stage === key);
          const results = attempt?.results;
          const missed = results?.flatMap((result, bar) => {
            if (result === "onTime") return [];
            const bars = readingLesson(key).bars;
            const chord = bars[bar][0].chord;
            const change = bar ? bars[bar - 1][0].chord + " → " + chord : chord;
            return [t("miss", { bar: bar + 1, change, outcome: t(result) })];
          });
          return <li key={key} className="py-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold">{t(key)}</h2>
              <span className="text-sm tabular-nums">{results?.length === 8
                ? t("score", { count: onTime(results) })
                : results ? t("partial", { count: results.length }) : t(attempt ? "inProgress" : "unplayed")}</span>
            </div>
            {!!missed?.length && <details className="mt-1 text-sm text-muted-foreground">
              <summary className="cursor-pointer">{t("transitions", { count: missed.length })}</summary>
              <ul className="mt-1 space-y-1">{missed.map((line) => <li key={line}>{line}</li>)}</ul>
            </details>}
          </li>;
        })}
      </ol>}
      {difference !== null && <p>{t("comparison", { direction: difference > 0 ? "up" : difference < 0 ? "down" : "same", count: Math.abs(difference) })}</p>}
      {drillFeedback && <p role="status">{drillFeedback}</p>}
      {error && <p role="alert">{t(error)}</p>}
      {!records && !error && <p role="status">{t("loading")}</p>}
      {busy && <p role="status">{t("saving")}</p>}
      {unsaved ? <Button disabled={busy} onClick={() => void save(unsaved)}>{t("retrySave")}</Button>
        : !records && error ? <Button onClick={() => { setError(null); setReload((n) => n + 1); }}>{t("retry")}</Button>
        : records && <div className="flex flex-col items-start gap-3">
          {rows.some((a) => a.stage === "before" && a.results !== null) &&
            <Button variant={stage === "practice" || (focus.stages.size > 1 && stage !== "after") ? "default" : "outline"}
              disabled={busy} onClick={() => void start("practice")}>{t("drill", { change: focus.label })}</Button>}
          {reserved && reserved.attemptId !== beginCommand?.attemptId ? <>
            <p className="text-sm">{t("resumeNotice")}</p>
            <Button variant="outline" disabled={busy} onClick={() => void save(command(reserved.stage, reserved.attemptId, []))}>{t("closeTake")}</Button>
          </> : waiting ? <p role="status" className="text-sm">{t("due", { date: format.dateTime(new Date(due), { month: "long", day: "numeric", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })}</p>
          : stage && stage !== "practice" && <Button variant={stage === "followup" && focus.stages.size > 1 ? "outline" : "default"} disabled={busy} onClick={() => void start(stage)}>{t(`start_${stage}`)}</Button>}
        </div>}
    </section>
  );
}
