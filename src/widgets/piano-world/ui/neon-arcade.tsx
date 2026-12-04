"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { NeonActivityDialog, NEON_ACTION } from "./neon-activity-dialog";

const NOTES = [60, 62, 64, 67];
const COLORS = ["#91ded4", "#efd086", "#f1a4c4", "#c1bafa"];
type Phase = "idle" | "listen" | "repeat" | "miss" | "won";

export function NeonArcade({ onClose, play }: { onClose: () => void; play: (midi: number) => void }) {
  const t = useTranslations("neonDistrict");
  const [phase, setPhase] = useState<Phase>("idle");
  const [phrase, setPhrase] = useState<number[]>([]);
  const [length, setLength] = useState(3);
  const [matched, setMatched] = useState(0);
  const [light, setLight] = useState<number | null>(null);
  const active = useRef(false);
  const cursor = useRef(0);
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(release.current), []);
  useEffect(() => {
    if (phase !== "listen") return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 0; i < length; i++) {
      const pad = phrase[i];
      const at = 550 + i * 720;
      timers.push(
        setTimeout(() => {
          setLight(pad);
          play(NOTES[pad]);
        }, at),
      );
      timers.push(setTimeout(() => setLight(null), at + 450));
    }
    timers.push(
      setTimeout(
        () => {
          active.current = true;
          setPhase("repeat");
        },
        550 + length * 720,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [length, phase, phrase, play]);
  function begin() {
    clearTimeout(release.current);
    active.current = false;
    cursor.current = 0;
    setLight(null);
    setMatched(0);
    setLength(3);
    setPhrase(Array.from({ length: 5 }, () => Math.floor(Math.random() * NOTES.length)));
    setPhase("listen");
  }
  function press(pad: number) {
    if (!active.current) return;
    clearTimeout(release.current);
    play(NOTES[pad]);
    setLight(pad);
    release.current = setTimeout(() => setLight(null), 165);
    if (pad !== phrase[cursor.current]) {
      active.current = false;
      setPhase("miss");
      return;
    }
    cursor.current++;
    setMatched(cursor.current);
    if (cursor.current === length) {
      active.current = false;
      if (length === 5) {
        setPhase("won");
        return;
      }
      cursor.current = 0;
      setMatched(0);
      setLength(length + 1);
      setPhase("listen");
    }
  }
  const pressByKey = useEffectEvent((e: KeyboardEvent) => {
    if (!active.current || e.repeat || e.altKey || e.metaKey || e.ctrlKey || !/^[1-4]$/.test(e.key)) return;
    e.preventDefault();
    press(Number(e.key) - 1);
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => pressByKey(e);
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  return (
    <NeonActivityDialog title={t("neonArcade")} description={t("arcadeHelp")} onClose={onClose}>
      <div className="rounded-xl border border-[#4b7878] bg-[#101e26] p-4 text-center" role="status">
        <div className="text-sm text-[#add5c7]">{t(phase, { round: length - 2, matched, length })}</div>
        <div className="h-11 text-4xl font-bold tabular-nums" aria-live={phase === "listen" ? "polite" : "off"}>
          {light === null ? "·" : light + 1}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {NOTES.map((note, i) => (
          <button
            key={note}
            type="button"
            aria-label={t("pad", { n: i + 1 })}
            disabled={phase !== "repeat"}
            onClick={() => press(i)}
            className="min-h-14 rounded-xl border-b-4 border-black/30 font-mono text-xl font-bold text-[#152736] outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
            style={{ background: COLORS[i], boxShadow: light === i ? "inset 0 0 0 4px white" : undefined }}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {phase === "idle" || phase === "miss" || phase === "won" ? (
        <button type="button" className={NEON_ACTION} onClick={begin}>
          {t(phase === "idle" ? "play" : "again")}
        </button>
      ) : null}
    </NeonActivityDialog>
  );
}
