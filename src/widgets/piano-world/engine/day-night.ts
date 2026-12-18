import { worldFraction } from "../world-clock";

const PHASE_ZERO_HOUR = 6.5;
export const localDayFraction = worldFraction;

export interface Sky {
  /** 0 = full day, 1 = deep night */
  night: number;
  /** sun height: -1 (midnight) … 1 (noon) */
  elevation: number;
  /** sun direction around the island, radians */
  azimuth: number;
  background: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  ambient: number;
  /** what water reflects: blue by day, orange at dusk, deep blue at night */
  reflection: string;
  /** unit vector toward the light that casts shadows (the sun, or the moon at night) */
  lightDir: [number, number, number];
}

type RGB = [number, number, number];

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const toHex = ([r, g, b]: RGB) =>
  `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: string, b: string, t: number) => {
  const x = hex(a);
  const y = hex(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
};
const smooth = (edge0: number, edge1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/*
 * Day: a faintly warm sun over a faintly cool sky fill, with a little green
 * bounce from the grass, so shaded sides read cool and lit sides warm.
 * The day sky is a breath of blue rather than paper white: it is also the fog,
 * so the far shore and the sea fade into haze, not into the page.
 * Dawn is rosier and cooler than the amber dusk; night is moonlit blue, with
 * the moon bright enough over a dimmer fill that shapes still have a lit side.
 */
const DAY = { background: "#f2f8fb", sun: "#fff7ec", sky: "#f2f6ff", ground: "#e2e1cc", reflection: "#9fd0ee" };
export const PASTURE_DAY = { background: "#ffdcad", sun: "#ffe1ac", sky: "#fff0d6", ground: "#b58b70", reflection: "#e7b4c0" };
const DAWN = { background: "#fbe1d9", sun: "#ffc4a6", sky: "#f2d4de", ground: "#cbb0a6", reflection: "#e7b4c0" };
const DUSK = { background: "#ffd9b8", sun: "#ffb27a", sky: "#ffd0a8", ground: "#c9a890", reflection: "#f2b48a" };
const NIGHT = { background: "#0d1330", sun: "#b6c4ff", sky: "#3a4a8a", ground: "#18203a", reflection: "#1c2a55" };

// Diffuse salt haze above the keep, with low raking light on the windward stone.
export const KEEP_DAY = { background: "#a0aeac", sun: "#ffeaca", sky: "#bbcfe2", ground: "#86918e", reflection: "#576862" };
const KEEP_DAWN = { background: "#b7aa8c", sun: "#ffca84", sky: "#d0c6b5", ground: "#94816b", reflection: "#8f8165" };
const KEEP_DUSK = { background: "#c3a064", sun: "#ffb04d", sky: "#d3b996", ground: "#a6855e", reflection: "#886343" };
const KEEP_NIGHT = { background: "#34474f", sun: "#a3c3d6", sky: "#8199ac", ground: "#667578", reflection: "#29393c" };

/** The shadow light counts as the sun above this elevation (see skyAt: elevation = sin(2π·phase) + 0.25). */
const DAY_ELEVATION = 0.05;
/** Cycle phases where that happens: from DAY_START, for DAY_LENGTH of the cycle. */
const DAY_START = Math.asin(DAY_ELEVATION - 0.25) / (Math.PI * 2);
const DAY_LENGTH = 0.5 - 2 * DAY_START;

/**
 * The shadow-casting light's direction. The sun crosses from east (+x) to
 * west (−x) on the camera's side of the sky, so shadows fall away up the
 * screen and swing through the day; it's high at noon (short shadows) and
 * low morning and evening (long ones). At night the moon takes over, with
 * the same arc. Never lower than ~22° so shadows stay readable.
 */
function lightDirection(phase: number, elevation: number): [number, number, number] {
  const day = elevation > DAY_ELEVATION;
  // 0 at sunrise/moonrise … 1 at sunset/moonset
  // wrap around midnight of the cycle, so the light never jumps across the sky at dawn or dusk
  const arc = day
    ? ((phase - DAY_START + 1) % 1) / DAY_LENGTH
    : ((phase - DAY_START - DAY_LENGTH + 2) % 1) / (1 - DAY_LENGTH);
  const across = Math.cos(Math.min(1, Math.max(0, arc)) * Math.PI); // +1 east … −1 west
  const height = Math.max(0.38, Math.sin(Math.min(1, Math.max(0, arc)) * Math.PI) * 1.25);
  const x = across * 0.9;
  const y = height;
  const z = 0.55;
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** The sky at a given wall-clock time (ms since epoch). */
export function skyAt(nowMs: number, location: "island" | "citadel" | "pasture" = "island"): Sky {
  const phase = (((localDayFraction(nowMs) - PHASE_ZERO_HOUR / 24) % 1) + 1) % 1;
  // a longer day than night: the sun spends ~60% of the cycle above the horizon
  const elevation = Math.sin(phase * Math.PI * 2) + 0.25;
  const night = 1 - smooth(-0.2, 0.3, elevation);
  // dusk/dawn: strongest when the sun is near the horizon
  const dusk = Math.max(0, 1 - Math.abs(elevation - 0.05) / 0.35);

  // mornings (sun rising) take the dawn palette, evenings the dusk one; blended across noon and midnight
  const morning = smooth(-0.2, 0.2, Math.cos(phase * Math.PI * 2));
  const golden = dusk * (1 - night);

  const keep = location === "citadel";
  const [daySky, duskSky, dawnSky, nightSky] = keep
    ? [KEEP_DAY, KEEP_DUSK, KEEP_DAWN, KEEP_NIGHT]
    : [location === "pasture" ? PASTURE_DAY : DAY, DUSK, DAWN, NIGHT];
  const tint = (key: keyof typeof DAY) =>
    mix(mix(daySky[key], mix(duskSky[key], dawnSky[key], morning), golden), nightSky[key], night);
  const lightDir = lightDirection(phase, elevation);
  if (keep) {
    // Tilt the arc across the ramparts. Keep the shadow camera's input normalized.
    const [x, y, z] = lightDir;
    const length = Math.hypot(x, y * 0.51, z);
    lightDir[0] = (0.8 * x + 0.6 * z) / length;
    lightDir[1] = (0.51 * y) / length;
    lightDir[2] = (0.8 * z - 0.6 * x) / length;
  }
  return {
    night,
    elevation,
    azimuth: phase * Math.PI * 2,
    background: tint("background"),
    sunColor: tint("sun"),
    // the low sun is a little softer; the sky fill eases off with it
    sunIntensity: keep ? 2.45 - night * 1.29 : 2.2 - night * 1.35 - golden * 0.2,
    hemiSky: tint("sky"),
    hemiGround: tint("ground"),
    ambient: keep ? 1.48 - night * 0.12 : 1.9 - night * 1.1 - golden * 0.1,
    reflection: tint("reflection"),
    lightDir,
  };
}
