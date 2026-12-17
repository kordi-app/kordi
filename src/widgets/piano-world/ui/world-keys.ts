import type { Action } from "../engine/meadow-hunt";
import type { EmoteId } from "../engine/interactables";

export const emoteKeys = { wave: "5", clap: "6", dance: "7", sit: "8" } as const satisfies Record<EmoteId, string>;
export const huntKeys = { cut: "J", chord: "K", health: "1", focus: "2" } as const satisfies Record<Action, string>;

// Use physical keys so the bindings also work with the Korean IME selected.
export function matchesKey(code: string, key: string) {
  return code === "Key" + key || code === "Digit" + key || code === "Numpad" + key;
}
