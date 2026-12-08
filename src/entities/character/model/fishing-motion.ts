/** Times use the fishing ledger's wall clock. The presentation never changes the bite window. */
export interface RodAction {
  castAt: number;
  biteAt: number;
  endAt: number;
  lureKey?: string | null;
  reelAt: number;
  caught: boolean;
  dry?: boolean;
  lure?: { x: number; z: number };
  lureProfile?: readonly [shape: number, scale: number];
  target?: { x: number; z: number };
}
export interface FishingMotion extends RodAction {
  /** World controller converts its water target to Kordi's local model units. */
  distance: number;
  lateral?: number;
  /** Small pitch offset while the player raises or lowers their aim. */
  aimPitch?: number;
  waterY: number;
  reduced: boolean;
}
export const IDLE_ROD: RodAction = { castAt: 0, biteAt: 0, endAt: 0, reelAt: 0, caught: false };

export function rodLineActive(state: RodAction, now: number) {
  if (state.reelAt) return state.reelAt > 0 && now >= state.reelAt && now - state.reelAt < 940;
  return state.castAt > 0 && now <= state.endAt + 580;
}

export function nibbleOffsets(waitMs: number): readonly number[] {
  if (waitMs >= 4800) return [2100, 1350, 600];
  if (waitMs >= 3900) return [1420, 680];
  return [820];
}

export function rodPose(state: FishingMotion, now: number, reduced = false) {
  const t = (now - state.castAt) / 1000,
    reel = (now - state.reelAt) / 1000;
  const landed = Math.min(1, Math.max(0, (t - 0.27) / 0.59));
  const biting = !state.dry && !state.reelAt && state.biteAt > 0 && now >= state.biteAt && now <= state.endAt;
  const wait = state.biteAt - state.castAt;
  const beforeBite = state.biteAt - now;
  let nibble = 0;
  if (!state.dry && !state.reelAt && t > 0.86 && beforeBite > 0) {
    for (const offset of nibbleOffsets(wait)) {
      nibble = Math.max(nibble, 1 - Math.abs(beforeBite - offset) / 150);
    }
  }
  const deployed = rodLineActive(state, now);
  const pulling = Boolean(state.reelAt && deployed);
  const cast = !state.reelAt && deployed;
  const toss = cast && t >= 0 && t < 0.86;
  const ease = (x: number) => {
    const v = Math.max(0, Math.min(1, x));
    return v * v * (3 - 2 * v);
  };
  const lift = pulling
    ? 0.94 * Math.sin(Math.PI * ease(reel / 0.8))
    : toss
      ? 0.86 * Math.sin(Math.PI * ease(t / 0.31))
      : 0;
  let pitch = 0.41 + (state.aimPitch ?? 0);
  if (cast)
    pitch =
      t < 0.27
        ? 0.41 - 0.77 * ease(t / 0.27)
        : t < 0.5
          ? -0.36 + 1.46 * ease((t - 0.27) / 0.23)
          : 1.1 - 0.35 * ease((t - 0.5) / 0.34);
  if (biting && !pulling) pitch += 0.12 * Math.sin((now - state.biteAt) * 0.014);
  if (pulling) pitch = 0.75 - 1.03 * Math.sin(Math.PI * ease(reel / 0.91));
  if (reduced) pitch = pulling ? 0.38 : cast ? 0.73 : 0.41 + (state.aimPitch ?? 0);
  const releaseAtReel = Math.min(1, Math.max(0, (state.reelAt - state.castAt - 270) / 590));
  const progress = pulling ? releaseAtReel * (1 - ease(reel / 0.69)) : cast ? landed : 0;
  const splash = pulling ? 0 : cast && !reduced ? Math.max(0, 1 - Math.abs(t - 0.92) / 0.28) : 0;
  return { nibble, pitch, lift: reduced ? 0 : lift, progress, biting, pulling, toss, cast, splash, reel };
}
