import type { CastTarget } from "../../fishing-target";

export const AIM_ARROWS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
} as const;

export type AimArrow = keyof typeof AIM_ARROWS;
export type AimResult = "valid" | "invalid";
export type AimPointer = Pick<PointerEvent, "clientX" | "clientY">;

export interface FishingAim {
  preview: (pointer: AimPointer) => void;
  leave: () => void;
  pressArrow: (arrow: AimArrow, onStatus: (status: AimResult) => void, stickAmount?: number) => void;
  releaseArrow: (arrow?: AimArrow) => void;
  /** Click the water, confirm a keyboard selection, or cast along the player's heading. */
  target: (pointer: AimPointer | null) => CastTarget | null;
  /** Keep facing the confirmed point while the cast is being saved. */
  hold?: (target: CastTarget, origin?: "pointer") => () => void;
  /** Restore a confirmed point that came back from the ledger. */
  remember?: (target: CastTarget) => void;
  clear: () => void;
}

export function isAimArrow(code: string): code is AimArrow {
  return Object.hasOwn(AIM_ARROWS, code);
}
