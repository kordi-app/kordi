import { readStored, writeStored } from "@/shared/lib/storage";
import type { CourseId } from "../../engine/course";

export interface CourseRun {
  course: CourseId;
  reached: number;
  litStars: number;
  finished: boolean;
}

/** A time from an older build still counts as a clear. */
export function hasCleared(course: CourseId): boolean {
  if (readStored<boolean>(`world.cleared.${course}`, false)) return true;
  const legacy = readStored<unknown>(`world.course-best.${course}`, null);
  return typeof legacy === "number" && Number.isFinite(legacy) && legacy > 0;
}

export function markCleared(course: CourseId) {
  writeStored(`world.cleared.${course}`, true);
}
