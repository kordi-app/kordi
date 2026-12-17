"use client";

import { useEffect, useState } from "react";
import type { RewardId, TailorItemId } from "@/entities/character";

export type WorldItem = RewardId | TailorItemId;
type Items = readonly WorldItem[];
interface Notices {
  rewards?: Items;
  wardrobe?: Items;
  queue: Items;
}

// The first snapshot of each source is existing inventory. Keep that baseline
// through disconnects, and never announce the same grant twice on a refetch.
export function receiveItems(state: Notices, rewards = state.rewards, wardrobe = state.wardrobe): Notices {
  if (rewards === state.rewards && wardrobe === state.wardrobe) return state;
  const queue = [...state.queue];
  function merge(known?: Items, incoming?: Items) {
    if (!known || !incoming || known === incoming) return known ?? incoming;
    const added = incoming.filter(id => !known.includes(id));
    if (!added.length) return known;
    queue.push(...added);
    return known.every(id => incoming.includes(id)) ? incoming : [...known, ...added];
  }
  const seenRewards = merge(state.rewards, rewards);
  const seenWardrobe = merge(state.wardrobe, wardrobe);
  if (seenRewards === state.rewards && seenWardrobe === state.wardrobe) return state;
  return { rewards: seenRewards, wardrobe: seenWardrobe, queue };
}

export function useItemNotices(rewards: Items | undefined, wardrobe: Items | undefined, paused: boolean) {
  const [state, setState] = useState<Notices>({ rewards, wardrobe, queue: [] });
  const next = receiveItems(state, rewards, wardrobe);
  if (next !== state) setState(next);
  const item = paused ? undefined : state.queue[0];
  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(() => {
      setState(current => ({ ...current, queue: current.queue.slice(1) }));
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [item]);
  return item;
}
