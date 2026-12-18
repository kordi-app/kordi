"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RewardId } from "@/entities/character";
import { storageKey } from "@/shared/lib/storage";
import type { CourseId } from "../../engine/course";
import { isHuntingField, type HuntingField } from "../../engine/hunting-field";
import type { Arrival } from "../../engine/physics";
import { REGIONS, arrivalPoint, isRegionId, type RegionDef, type RegionId } from "../../engine/regions";
import { REWARD_OF } from "./use-course-run";
import { hasCleared } from "./course-record";
import { foundBefore, isSecretPlace } from "./secret-places";

const FADE_MS = 260;
const VISIT_KEY = storageKey("world.course-visit");

interface RegionEntry {
  loginTarget?: HuntingField;
  region: RegionId;
  from: RegionId | null;
}

/** History state belongs to this tab's exact entry: it survives reload, while a copied URL starts fresh. */
export function readRegionLink() {
  const param = new URLSearchParams(window.location.search).get("region");
  const region = isRegionId(param) ? param : "hall";
  const saved = window.history.state?.[VISIT_KEY];
  const from = saved?.from;
  const validSource = from === null || (isRegionId(from) && REGIONS[from].portals.some((portal) => portal.to === region));
  const visit: RegionEntry | null = REGIONS[region].course && saved?.region === region && validSource ? { region, from } : null;
  return { region, visit };
}

export const stages: readonly CourseId[] = ["clouds", "night", "ruins", "lagoon", "clockwork", "symphony"];

/** A clear opens the following stage. Explicit links may ask for an earlier one. */
function unlockedCourse(cleared: (id: CourseId) => boolean, limit?: CourseId): CourseId {
  for (let i = limit ? stages.indexOf(limit) : stages.length - 1; i > 0; i--) {
    if (cleared(stages[i - 1])) return stages[i];
  }
  return "clouds";
}

export type Destination = RegionId | { stage: CourseId };

/** A manual selection always starts at the bottom, even when going back one stage. */
export function stageEntry(stage: CourseId, rewards: readonly RewardId[]): RegionEntry | null {
  const unlocked = unlockedCourse(id => rewards.includes(REWARD_OF[id]), stage);
  return unlocked === stage ? { region: stage, from: null } : null;
}

export function portalEntry(from: RegionId, to: RegionId, rewards: readonly RewardId[]): RegionEntry {
  // Only the waterfall entrance skips ahead. Save a start, not a summit return.
  if (from === "hall" && to === "clouds") {
    return { region: unlockedCourse((id) => rewards.includes(REWARD_OF[id])), from: null };
  }
  // Returning to town after a defeat always puts the hunter at its northern path.
  if (to === "yeoul" && isHuntingField(from)) return { region: to, from: "meadow" };
  return { region: to, from };
}

/** Members' course clears live on their character; guests' clears live in this browser. */
export function resolveRegionLink(link: ReturnType<typeof readRegionLink>, memberRewards: readonly RewardId[] | null, needsVillage = false): RegionEntry {
  if (needsVillage && memberRewards !== null) return { region: "yeoul", from: "meadow" };
  // Keep guests at the village end of the path even on a pasted URL or expired session.
  if (isHuntingField(link.region) && memberRewards === null) {
    return { region: "yeoul", from: "meadow", loginTarget: link.region };
  }
  if (link.visit) return link.visit;
  const cleared = (course: CourseId) => memberRewards === null
    ? hasCleared(course)
    : memberRewards.includes(REWARD_OF[course]);
  const course = REGIONS[link.region].course;
  let region = course ? unlockedCourse(cleared, course.id) : link.region;
  if (isSecretPlace(region) && !foundBefore(region)) region = "hall";
  return { region, from: null };
}

function replaceRegionEntry(entry: RegionEntry) {
  const url = new URL(window.location.href);
  if (entry.region === "hall") url.searchParams.delete("region");
  else url.searchParams.set("region", entry.region);
  const state = { ...window.history.state };
  if (REGIONS[entry.region].course) state[VISIT_KEY] = entry;
  else delete state[VISIT_KEY];
  window.history.replaceState(state, "", url);
}

export function useRegionTravel(initialEntry: RegionEntry) {
  const [regionId, setRegionId] = useState(initialEntry.region);
  const region = REGIONS[regionId];
  /** For callbacks that must see the region without re-subscribing */
  const regionRef = useRef<RegionDef>(region);
  const [arrival, setArrival] = useState<Arrival>(() => arrivalPoint(regionId, initialEntry.from));
  const [fading, setFading] = useState(false);
  const transitioning = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const firstEntry = useRef(initialEntry);
  useEffect(() => {
    const entry = firstEntry.current;
    const linked = new URLSearchParams(window.location.search).get("region");
    if (REGIONS[entry.region].course || (linked !== entry.region && (entry.region === "yeoul" || isRegionId(linked)))) {
      replaceRegionEntry(entry);
    }
  }, []);

  const travel = useCallback((destination: Destination, rewards: readonly RewardId[], onSwap: (next: RegionDef) => void) => {
    if (transitioning.current) return;
    const entry = typeof destination === "string"
      ? portalEntry(regionRef.current.id, destination, rewards)
      : stageEntry(destination.stage, rewards);
    if (!entry) return;
    const { region: to, from } = entry;
    transitioning.current = true;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFading(true);
    timer.current = setTimeout(
      () => {
        const next = REGIONS[to];
        regionRef.current = next;
        onSwap(next);
        setRegionId(to);
        setArrival(arrivalPoint(to, from));
        replaceRegionEntry({ region: to, from });
        setFading(false);
        transitioning.current = false;
      },
      reduceMotion ? 0 : FADE_MS,
    );
  }, []);

  /** Jump to another spot in the same region (warp stones): the same fade, no region change. */
  const warp = useCallback((to: { x: number; z: number }, onArrive?: () => void) => {
    if (transitioning.current) return;
    transitioning.current = true;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFading(true);
    timer.current = setTimeout(
      () => {
        setArrival({ x: to.x, z: to.z }); // a fresh object: the scene places you on it
        setFading(false);
        onArrive?.();
        transitioning.current = false;
      },
      reduceMotion ? 0 : FADE_MS,
    );
  }, []);

  return { region, regionRef, arrival, fading, travel, warp };
}
