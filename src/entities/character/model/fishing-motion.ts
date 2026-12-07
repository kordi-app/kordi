/** Times use the fishing ledger's wall clock. The presentation never changes the bite window. */
export interface RodAction {
  castAt: number;
  biteAt: number;
  endAt: number;
  reelAt: number;
  caught: boolean;
  target?: { x: number; z: number };
}
export interface FishingMotion extends RodAction {
  /** World controller converts its water target to Kordi's local model units. */
  distance: number;
  lateral?: number;
  waterY: number;
  reduced: boolean;
}
export const IDLE_ROD: RodAction = { castAt: 0, biteAt: 0, endAt: 0, reelAt: 0, caught: false };

export function rodPose(state: FishingMotion, now: number, reduced = false) {
  const t = (now - state.castAt) / 1000,
    reel = (now - state.reelAt) / 1000;
  const landed = Math.min(1, Math.max(0, (t - 0.27) / 0.59));
  const biting = !state.reelAt && state.biteAt > 0 && now >= state.biteAt && now <= state.endAt;
  const wait = state.biteAt - state.castAt;
  const taps = wait >= 4900 ? 3 : wait >= 3700 ? 2 : 1;
  const beforeBite = (state.biteAt - now) / 1000;
  let nibble = 0;
  if (!state.reelAt && t > 0.86 && beforeBite > 0) {
    for (let i = 0; i < taps; i++) {
      nibble = Math.max(nibble, 1 - Math.abs(beforeBite - (0.84 + i * 0.78)) / 0.15);
    }
  }
  const pulling = state.reelAt > 0 && reel >= 0 && reel < 0.94;
  const cast = state.castAt > 0 && !state.reelAt && now <= state.endAt + 580;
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
  let pitch = 0.41;
  if (cast)
    pitch =
      t < 0.27
        ? 0.41 - 0.77 * ease(t / 0.27)
        : t < 0.5
          ? -0.36 + 1.46 * ease((t - 0.27) / 0.23)
          : 1.1 - 0.35 * ease((t - 0.5) / 0.34);
  if (biting && !pulling) pitch += 0.12 * Math.sin((now - state.biteAt) * 0.014);
  if (pulling) pitch = 0.75 - 1.03 * Math.sin(Math.PI * ease(reel / 0.91));
  if (reduced) pitch = pulling ? 0.38 : cast ? 0.73 : 0.41;
  const releaseAtReel = Math.min(1, Math.max(0, (state.reelAt - state.castAt - 270) / 590));
  const progress = pulling ? releaseAtReel * (1 - ease(reel / 0.69)) : cast ? landed : 0;
  const splash = pulling ? 0 : cast && !reduced ? Math.max(0, 1 - Math.abs(t - 0.92) / 0.28) : 0;
  return { nibble, pitch, lift: reduced ? 0 : lift, progress, biting, pulling, toss, cast, splash, reel };
}
