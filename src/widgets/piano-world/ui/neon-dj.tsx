"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { DJ_BEAT, DJ_CUES, DJ_DURATION, DJ_WINDOW, judgeDjHit } from "../engine/neon-dj";
import { fishingTransaction } from "../lib/neon-fishing-store";
import { NeonActivityDialog, NEON_ACTION } from "./neon-activity-dialog";

const PITCHES = [72, 75, 79, 82, 84, 79, 75, 70];
const ROOTS = [48, 44, 51, 46];
const LOOKAHEAD = 1650;
const REWARD_HITS = 12;
type Feedback = "perfect" | "good" | "offBeat";
const initial = { hits: 0, combo: 0, best: 0, score: 0, feedback: null as Feedback | null, hitMask: 0 };

export function NeonDj({ owner, play, drum, onClose }: {
  owner: string;
  play: (midi: number) => void;
  drum: (midi: number, accent: boolean) => void;
  onClose: () => void;
}) {
  const t = useTranslations("neonDistrict");
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState(initial);
  const [payment, setPayment] = useState<"idle" | "saving" | "paid" | "already" | "failed">("idle");
  const tapButton = useRef<HTMLButtonElement>(null);
  const replayButton = useRef<HTMLButtonElement>(null);
  const start = useRef(0);
  const claimed = useRef(new Set<number>());
  const expired = useRef(0);
  const lastBeat = useRef(-1);

  const tick = useEffectEvent((time: number) => {
    const timeIntoSong = time - start.current;
    if (timeIntoSong >= DJ_DURATION) {
      setPhase("done");
      return false;
    }
    setElapsed(timeIntoSong);
    const beat = Math.floor(timeIntoSong / DJ_BEAT);
    if (beat >= 0 && beat !== lastBeat.current) {
      lastBeat.current = beat;
      drum(beat % 2 === 0 ? 34 : 42, beat % 4 === 0);
      if (beat % 2 === 0) play(ROOTS[Math.floor(beat / 4) % ROOTS.length] + (beat % 4 === 2 ? 7 : 0));
    }
    while (DJ_CUES[expired.current] + DJ_WINDOW < timeIntoSong) {
      if (!claimed.current.has(expired.current)) {
        setResult((current) => current.combo > 0 ? { ...current, combo: 0 } : current);
      }
      expired.current++;
    }
    return true;
  });

  useEffect(() => {
    if (phase === "done") replayButton.current?.focus();
    if (phase !== "playing") return;
    tapButton.current?.focus();
    let frame = requestAnimationFrame(function draw(time) {
      if (tick(time)) frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  function begin() {
    claimed.current = new Set();
    expired.current = 0;
    lastBeat.current = -1;
    start.current = performance.now();
    setElapsed(0);
    setResult(initial);
    setPhase("playing");
  }

  function tap() {
    const hit = judgeDjHit(performance.now() - start.current, claimed.current);
    if (!hit) {
      setResult((r) => ({ ...r, combo: 0, feedback: "offBeat" }));
      return;
    }
    claimed.current.add(hit.index);
    play(PITCHES[hit.index % PITCHES.length]);
    setResult((r) => ({
      hits: r.hits + 1,
      combo: r.combo + 1,
      best: Math.max(r.best, r.combo + 1),
      score: r.score + (hit.perfect ? 100 : 60) + Math.min(r.combo, 8) * 5,
      feedback: hit.perfect ? "perfect" : "good",
      hitMask: r.hitMask | (1 << hit.index),
    }));
  }

  async function claim() {
    setPayment("saving");
    try {
      const { receipt } = await fishingTransaction(owner, { type: "dispatchBonus" });
      setPayment(receipt?.type === "dispatchPaid" ? "paid" : "already");
    } catch {
      setPayment("failed");
    }
  }

  const visible = phase === "playing"
    ? DJ_CUES.map((at, index) => ({ at, index })).filter(({ at, index }) =>
        (result.hitMask & (1 << index)) === 0 && at - elapsed >= -DJ_WINDOW && at - elapsed < LOOKAHEAD)
    : [];
  const inZone = visible.some(({ at }) => Math.abs(at - elapsed) <= DJ_WINDOW);
  return (
    <NeonActivityDialog title={t("neonDispatch")} description={t("djHelp")} onClose={onClose}>
      <div className="rounded-xl border border-teal-300/30 bg-[#101827] p-3">
        <div className="mb-2 flex justify-between gap-2 text-sm font-semibold tabular-nums">
          <span>{t("djScore", { score: result.score })}</span>
          <span>{t("djCombo", { count: result.combo })}</span>
        </div>
        <div className="relative h-16 overflow-hidden rounded-lg border border-slate-500 bg-slate-950 motion-reduce:hidden" aria-hidden>
          <div className="absolute inset-y-0 left-[20%] w-[22.3%] -translate-x-1/2 border-x border-teal-300/60 bg-teal-300/15" />
          <div className="absolute inset-y-0 left-[20%] w-px bg-teal-200" />
          {visible.map(({ at, index }) => (
            <span key={index} className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-sm border border-white bg-pink-400"
              style={{ left: `${20 + (at - elapsed) * 80 / LOOKAHEAD}%` }} />
          ))}
        </div>
        <div className="mt-2 min-h-6 text-center font-semibold text-teal-100" role="status">
          {phase === "playing" && (result.feedback ? t(result.feedback) : t("djReady"))}
          {phase === "done" && t("djResults", { hits: result.hits, total: DJ_CUES.length, best: result.best })}
        </div>
      </div>
      {phase === "playing" ? (
        <button
          ref={tapButton}
          className={`${NEON_ACTION} min-h-16 select-none ${inZone ? "ring-2 ring-inset ring-amber-300 bg-[#f8d999]" : ""}`}
          onKeyDown={(e) => {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            if (!e.repeat) tap();
          }}
          onClick={tap}
        >
          <span className="motion-safe:hidden">{inZone ? t("djNow") : t("djTap")}</span>
          <span className="motion-reduce:hidden">{t("djTap")}</span>
        </button>
      ) : (
        <button ref={replayButton} className={NEON_ACTION} onClick={begin}>{t(phase === "idle" ? "play" : "again")}</button>
      )}
      {phase === "done" && result.hits >= REWARD_HITS && (payment === "idle" || payment === "failed" || payment === "saving") ? (
        <button className={NEON_ACTION} disabled={payment === "saving"} onClick={claim}>{t("djClaim")}</button>
      ) : null}
      {payment !== "idle" ? <p className="text-sm" role="status">{t(`djPayment_${payment}`)}</p> : null}
    </NeonActivityDialog>
  );
}
