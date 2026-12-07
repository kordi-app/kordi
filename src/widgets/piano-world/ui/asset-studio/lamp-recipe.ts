export const LAMP_STYLES = ["hall", "neon"] as const;
export const LAMP_SHADES = ["lantern", "blade"] as const;
export const LAMP_COLORS = { amber: "#ffcb85", cyan: "#57e9ff", pink: "#ff83cf", white: "#eff4ff" } as const;
export const LAMP_LIMITS = {
  height: { min: 2.2, max: 6.6, step: 0.1 },
  reach: { min: 0.45, max: 1.6, step: 0.05 },
} as const;

export type LampStyle = (typeof LAMP_STYLES)[number];
export type LampShade = (typeof LAMP_SHADES)[number];
export type LampColor = keyof typeof LAMP_COLORS;
export type LampRecipe = {
  version: 1;
  kind: "street-lamp";
  style: LampStyle;
  shade: LampShade;
  height: number;
  reach: number;
  arms: 1 | 2;
  color: LampColor;
  lit: boolean;
};

export const LAMP_PRESETS: Record<LampStyle, LampRecipe> = {
  hall: { version: 1, kind: "street-lamp", style: "hall", shade: "lantern", height: 3.6, reach: 0.7, arms: 1, color: "amber", lit: true },
  neon: { version: 1, kind: "street-lamp", style: "neon", shade: "blade", height: 4.5, reach: 1, arms: 2, color: "cyan", lit: true },
};

const isStyle = (value: unknown): value is LampStyle => value === "hall" || value === "neon";
const isShade = (value: unknown): value is LampShade => value === "lantern" || value === "blade";
const isColor = (value: unknown): value is LampColor => typeof value === "string" && Object.hasOwn(LAMP_COLORS, value);
const inRange = (value: unknown, range: { min: number; max: number }): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max;

/** Recipes are portable data, never code or external asset URLs. */
export function parseLampRecipe(text: string): LampRecipe | null {
  if (text.length > 16384) return null;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return null; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { version, kind, style, shade, height, reach, arms, color, lit } = value as Partial<LampRecipe>;
  if (version !== 1 || kind !== "street-lamp" || !isStyle(style) || !isShade(shade)
    || !inRange(height, LAMP_LIMITS.height) || !inRange(reach, LAMP_LIMITS.reach)
    || (arms !== 1 && arms !== 2) || !isColor(color) || typeof lit !== "boolean") return null;
  return { version, kind, style, shade, height, reach, arms, color, lit };
}

export function serializeLampRecipe(recipe: LampRecipe) {
  return JSON.stringify(recipe, null, 2) + "\n";
}
