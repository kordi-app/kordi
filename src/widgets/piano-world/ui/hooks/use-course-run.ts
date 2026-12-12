"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { courseRuntime, type CourseDef, type CourseId } from "../../engine/course";
import { hasCleared, markCleared, type CourseRun } from "./course-record";
import { readStored, writeStored } from "@/shared/lib/storage";
import type { HatId, RewardId } from "@/entities/character";

/** Guests keep course rewards in this browser: the hat each course unlocks. */
export const REWARD_OF: Record<CourseId, HatId> = { clouds: "crown", night: "star-crown", ruins: "flame-crown", lagoon: "tide-crown", clockwork: "chrono-crown", symphony: "maestro-crown" };
const readLocalRewards = (): HatId[] =>
  (Object.keys(REWARD_OF) as CourseId[]).filter((c) => hasCleared(c)).map((c) => REWARD_OF[c]);

const stages: readonly CourseId[] = ["clouds", "night", "ruins", "lagoon", "clockwork", "symphony"];

export function courseResume(last: unknown, rewards: readonly RewardId[]) {
  const saved = stages.findIndex(id => id === last);
  // Older saves only have crowns. The previous stage's crown opens the next start.
  for (let i = saved > 0 ? saved : stages.length - 1; i > 0; i--) {
    if (rewards.includes(REWARD_OF[stages[i - 1]])) return { id: stages[i], stage: i + 1 };
  }
  return null;
}

export function useCourseResume(owner: string, active: CourseId | undefined, rewards: readonly RewardId[]) {
  const key = `world.last-course.${owner}`;
  useEffect(() => {
    // Passing back through the entrance must not erase the last challenge.
    if (active && active !== "clouds") writeStored(key, active);
  }, [active, key]);
  return useMemo(() => active === "clouds" ? courseResume(readStored(key, null), rewards) : null,
    [active, key, rewards]);
}

const freshRun = (course: CourseId): CourseRun => ({ course, reached: 0, litStars: 0, finished: false });

export function useCourseRun(onFinish: () => void, initialCourse: CourseId = "clouds", signedIn = false) {
  const [localRewards, setLocalRewards] = useState<HatId[]>(() => signedIn ? [] : readLocalRewards());
  const [run, setRun] = useState(() => freshRun(initialCourse));
  const phase = useRef<"ready" | "climbing" | "summit">("ready");

  const enter = useCallback((course: CourseDef) => {
    phase.current = "ready";
    courseRuntime.litStars = 0;
    setRun(freshRun(course.id));
  }, []);

  const handlePlatform = useCallback((course: CourseDef, index: number | null) => {
    if (index === null) return enter(course);
    if (phase.current === "summit") return;
    const finished = index === course.goalIndex;
    if (finished) {
      const climbed = phase.current === "climbing";
      phase.current = "summit";
      if (!climbed || (course.id === "symphony" && courseRuntime.litStars !== 4)) return;
      if (!signedIn) {
        markCleared(course.id);
        setLocalRewards(readLocalRewards());
      }
      onFinish();
    } else {
      phase.current = "climbing";
      if (course.platforms[index].part === courseRuntime.litStars) courseRuntime.litStars++;
    }
    const litStars = courseRuntime.litStars;
    setRun(previous => ({ course: course.id, reached: Math.max(previous.reached, index), finished, litStars }));
  }, [enter, onFinish, signedIn]);

  return { run, localRewards, enter, handlePlatform };
}
