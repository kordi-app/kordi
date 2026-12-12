"use client";

import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { JumpIcon } from "./jump-icon";
import { midiToNoteName } from "@/shared/lib/music";
import { cn } from "@/shared/lib/utils";
import { COURSES } from "../../engine/course";
import type { CourseRun } from "../hooks/course-record";
import type { PianoWorldCopy } from "../copy";
import type { Melody } from "../../engine/melodies";
import type { MelodyProgress } from "../hooks/use-melody-game";
import { HUD_CARD } from "./surface";

/** Fill "{jump}" with the jump control: the Space key, or on touch screens the jump button's icon. */
function withJumpKey(template: string): ReactNode {
  const [before, after] = template.split("{jump}");
  if (after === undefined) return template;
  return (
    <>
      {before}
      <span className="pointer-coarse:hidden">Space</span>
      <JumpIcon aria-label="jump" className="hidden size-3.5 align-[-0.2em] pointer-coarse:inline" />
      {after}
    </>
  );
}

/**
 * Shared shape: title + value on top, a progress bar, a hint line. Centered at
 * the top on wide screens; on narrower ones it drops below the corner chips
 * (place name and note) so it never covers them.
 */
function ProgressCard({
  title,
  value,
  ratio,
  barClass,
  hint,
  children,
}: {
  children?: ReactNode;
  title: ReactNode;
  value: ReactNode;
  ratio: number;
  barClass: string;
  hint: ReactNode;
}) {
  const titleId = useId();
  const percent = Math.min(Math.max(ratio, 0), 1) * 100;
  return (
    <div
      className={cn(
        HUD_CARD,
        "pointer-coarse:landscape:top-16 pointer-coarse:landscape:left-[calc(7.75rem+env(safe-area-inset-left))] pointer-coarse:landscape:translate-x-0",
        "pointer-events-none absolute left-4 top-[7.5rem] w-[min(20rem,calc(100%-2rem))] px-4 pb-3 pt-3.5 hud-compact:w-[min(15rem,calc(100%-2rem))] hud-compact:px-3 hud-compact:pb-2.5 hud-compact:pt-2.5 md:left-6 md:top-32 lg:left-1/2 lg:top-6 lg:-translate-x-1/2",
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p id={titleId} className="truncate text-sm font-semibold -tracking-[0.01em] text-foreground">
          {title}
        </p>
        <div className="shrink-0">{value}</div>
      </div>
      {/* the track is ink on cream, not a second cream: an empty bar still has to read as a bar */}
      <div
        role="progressbar"
        aria-labelledby={titleId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-foreground/10"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none",
            barClass,
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground hud-compact:line-clamp-2">{hint}</p>
      {children}
    </div>
  );
}

/** The small count at a card's top right ("3 / 14") */
const COUNT = "text-xs font-medium tabular-nums text-muted-foreground";

export function MelodyCard({
  melody,
  progress,
  copy,
}: {
  melody: Melody;
  progress: MelodyProgress;
  copy: PianoWorldCopy;
}) {
  const total = melody.notes.length;
  const next = progress.done ? null : melody.notes[progress.step];
  return (
    <ProgressCard
      title={copy.melodies[melody.key]}
      value={<span className={COUNT}>{progress.done ? copy.melodyDone : `${progress.step} / ${total}`}</span>}
      ratio={progress.step / total}
      barClass="bg-warning"
      hint={
        next !== null
          ? withJumpKey(`${copy.melodyNext} ${midiToNoteName(next)} · ${copy.melodyHint}`)
          : copy.melodyNextSong
      }
    />
  );
}

export function CourseCard({ run, copy, resume }: {
  run: CourseRun;
  copy: PianoWorldCopy;
  resume: { stage: number; start: () => void } | null;
}) {
  const t = useTranslations("home.world");
  const justFinished = run.finished;
  // each course's own heading, hint and bar colour (the cloud course is the plain one).
  // The 500 steps: a 300 is too pale to tell from the track on cream.
  const look = {
    clouds: { title: copy.courseTitle, hint: withJumpKey(copy.courseHint), bar: "bg-palette-purple-500" },
    night: { title: copy.nightTitle, hint: copy.nightHint, bar: "bg-palette-yellow-500" },
    lagoon: { title: copy.lagoonTitle, hint: copy.lagoonHint, bar: "bg-cyan-400" },
    clockwork: { title: copy.clockworkTitle, hint: copy.clockworkHint, bar: "bg-amber-400" },
    symphony: { title: copy.symphonyTitle, hint: copy.symphonyHint, bar: "bg-violet-400" },
    ruins: { title: copy.ruinsTitle, hint: copy.ruinsHint, bar: "bg-palette-red-500" },
  }[run.course];

  return (
    <ProgressCard
      title={justFinished ? (run.course === "night" ? copy.nightDone : copy.courseDone) : look.title}
      value={run.course === "symphony" ? "✦ " + run.litStars + "/4" : null}
      ratio={run.reached / COURSES[run.course].goalIndex}
      barClass={look.bar}
      hint={justFinished ? copy.regions[run.course] : look.hint}
    >
      {resume && (
        <button type="button" onClick={resume.start}
          className="pointer-events-auto mt-2 min-h-11 w-full rounded-xl bg-palette-purple-700 px-3 text-sm font-semibold text-white hover:bg-palette-purple-800 active:scale-[.98]">
          {t("resumeCourse", { stage: resume.stage })}
        </button>
      )}
    </ProgressCard>
  );
}

/** The dream sea: the whale's notes you've found so far. */
export function DreamCard({ found, total, songMessage, copy }: { found: number; total: number; songMessage: string | null; copy: PianoWorldCopy }) {
  if (songMessage) {
    return (
      <p
        role="status"
        className={cn(
          HUD_CARD,
          "pointer-events-none absolute left-1/2 top-6 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 px-4 py-2 text-center text-sm text-foreground max-md:portrait:bottom-[12.5rem] max-md:portrait:top-auto",
        )}
      >
        {songMessage}
      </p>
    );
  }
  return (
    <ProgressCard
      title={copy.dreamTitle}
      value={
        <span className={COUNT}>
          {found} / {total}
        </span>
      }
      ratio={found / total}
      barClass="bg-palette-purple-500"
      hint={found >= total ? copy.dreamReady : copy.dreamHint}
    />
  );
}
