"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RewardId } from "@/entities/character";
import { storageKey } from "@/shared/lib/storage";
import type { Arrival } from "../../engine/physics";
import { REGIONS, arrivalPoint, isRegionId, type RegionDef, type RegionId } from "../../engine/regions";
import { REWARD_OF } from "./use-course-run";
import { hasCleared } from "./course-record";
import { foundBefore, isSecretPlace } from "./secret-places";

const FADE_MS = 260;
const VISIT_KEY = storageKey("world.course-visit");

interface RegionEntry {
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

/** Members' course clears live on their character; guests' clears live in this browser. */
export function resolveRegionLink(link: ReturnType<typeof readRegionLink>, memberRewards: readonly RewardId[] | null): RegionEntry {
  if (link.visit) return link.visit;
  const cleared = (course: keyof typeof REWARD_OF) => memberRewards === null
    ? hasCleared(course)
    : memberRewards.includes(REWARD_OF[course]);
  let region = link.region;
  if (region === "symphony" && !cleared("clockwork")) region = "clockwork";
  if (region === "clockwork" && !cleared("lagoon")) region = "lagoon";
  if (region === "lagoon" && !cleared("ruins")) region = "ruins";
  if (region === "ruins" && !cleared("night")) region = "night";
  if (region === "night" && !cleared("clouds")) region = "clouds";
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
    if (REGIONS[entry.region].course || (isRegionId(linked) && linked !== entry.region)) {
      replaceRegionEntry(entry);
    }
  }, []);

  const travel = useCallback((to: RegionId, onSwap: (next: RegionDef) => void) => {
    if (transitioning.current) return;
    transitioning.current = true;
    const from = regionRef.current.id;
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
