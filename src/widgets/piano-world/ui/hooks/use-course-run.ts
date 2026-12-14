"use client";

import { useCallback, useRef, useState } from "react";
import { courseRuntime, type CourseDef, type CourseId } from "../../engine/course";
import { hasCleared, markCleared, type CourseRun } from "./course-record";
import type { HatId } from "@/entities/character";

/** Guests keep course rewards in this browser: the hat each course unlocks. */
export const REWARD_OF: Record<CourseId, HatId> = { clouds: "crown", night: "star-crown", ruins: "flame-crown", lagoon: "tide-crown", clockwork: "chrono-crown", symphony: "maestro-crown" };
const readLocalRewards = (): HatId[] =>
  (Object.keys(REWARD_OF) as CourseId[]).filter((c) => hasCleared(c)).map((c) => REWARD_OF[c]);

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
