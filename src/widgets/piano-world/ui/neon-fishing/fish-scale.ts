import measurements from "../../lib/fish-measurements.json";
import type { Fish } from "../../lib/fishing-catalog";
import { SHADOW_PROFILES, type ShadowProfile } from "../../fishing-water";

export const KORDI_SCALE = 1.6;

// Local model units. Preserve small silhouettes and taper the largest specimens
// to fit the two-handed presentation. Use exactly the same curve in the water.
export function displayLength(mm: number) {
  const metres = mm / 1000;
  return .42 + .86 * Math.min(3, metres) + .65 * Math.tanh(Math.max(0, metres - 3));
}

export function shadowSize(fish: Fish, mm: number): ShadowProfile {
  const [form, base] = SHADOW_PROFILES[fish];
  const reach = measurements[fish][5];
  const length = displayLength(mm) * KORDI_SCALE;
  return [form, Math.min(length / reach, Math.max(1.5, base * 2.35))];
}

// Blender rest-pose lip (XYZ), then banked atlas lateral/forward offsets and span.
export const fishMeasurements = measurements;
