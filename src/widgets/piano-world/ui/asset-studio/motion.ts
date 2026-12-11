import type { KordiMotion } from "@/entities/character/three";
import { GRAVITY, JUMP_SPEED, RUN_SPEED, SPEED } from "../../engine/physics";
import { advanceLanding, landingImpulse } from "../../engine/landing";

export const FRAME_COUNT = 48;
const TAU = 2 * Math.PI;
const FLIGHT = 2 * JUMP_SPEED / GRAVITY;
const LAND_RECOVERY = 0.42;

export type Clip = "idle" | "walk" | "run" | "jump" | "swim";
export const CLIP_SECONDS: Record<Clip, number> = {
  idle: 1,
  walk: TAU / 11,
  run: TAU / (11 * RUN_SPEED / SPEED),
  jump: FLIGHT + LAND_RECOVERY,
  swim: TAU / 3,
};

export function samplePose(clip: Clip, frame: number, motion: KordiMotion) {
  const progress = Math.min(FRAME_COUNT - 1, Math.max(0, frame));
  motion.phase = clip === "idle" ? 0 : progress / FRAME_COUNT * TAU;
  motion.amount = clip === "walk" ? 1 : clip === "run" ? RUN_SPEED / SPEED : 0;
  motion.land = 0;
  motion.stretch = 0;

  if (clip !== "jump") return 0;
  const time = progress / (FRAME_COUNT - 1) * CLIP_SECONDS.jump;
  if (time >= FLIGHT) {
    if (progress < FRAME_COUNT - 1) advanceLanding(motion, landingImpulse(JUMP_SPEED), time - FLIGHT);
    return 0;
  }
  motion.stretch = Math.max(-0.4, (JUMP_SPEED - GRAVITY * time) / JUMP_SPEED);
  return Math.max(0, JUMP_SPEED * time - GRAVITY * time * time / 2);
}
