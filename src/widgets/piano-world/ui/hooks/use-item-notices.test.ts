import { expect, it } from "vitest";
import { receiveItems } from "./use-item-notices";

it("seeds the character and shop independently without announcing old items", () => {
  const signedIn = receiveItems({ queue: [] }, ["crown", "moon-whale"]);
  const loaded = receiveItems(signedIn, undefined, ["tide-sailor"]);
  expect(loaded.queue).toEqual([]);
  expect(receiveItems(loaded, ["moon-whale", "crown"], ["tide-sailor"])).toBe(loaded);
});

it("queues new rewards and purchases once, even after a reconnect or repeat clear", () => {
  const state = receiveItems({ queue: [], rewards: [], wardrobe: [] },
    ["flame-crown", "gold-necklace", "moon-whale"], ["tide-sailor"]);
  expect(state.queue).toEqual(["flame-crown", "gold-necklace", "moon-whale", "tide-sailor"]);
  const empty = receiveItems({ ...state, queue: [] }, [], undefined);
  const restored = receiveItems(empty, ["flame-crown", "gold-necklace", "moon-whale", "musicbox-brooch"], ["tide-sailor"]);
  expect(restored.queue).toEqual(["musicbox-brooch"]);
});
