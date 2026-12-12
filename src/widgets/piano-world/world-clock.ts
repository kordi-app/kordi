/** v1: Unix epoch at world midnight. Durations and daily rewards use real time. */
export const WORLD_DAY = 21_600_000;
export const worldFraction = (ms: number) => ((ms % WORLD_DAY + WORLD_DAY) % WORLD_DAY) / WORLD_DAY;
export const worldHour = (ms: number) => Math.floor(((ms % WORLD_DAY + WORLD_DAY) % WORLD_DAY) / 900_000);
export const worldDaylight = (ms: number) => worldHour(ms) >= 6 && worldHour(ms) < 19;
export function worldTime(ms: number) {
  const minutes = Math.floor(((ms % WORLD_DAY + WORLD_DAY) % WORLD_DAY) / 15_000);
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

let correction = 0;
export function synchronizeWorld(serverMs: number, transit = 0) {
  if (Number.isFinite(serverMs)) correction = Math.round(Date.now() - serverMs - transit);
}
export const worldNow = (local = Date.now()) => local - correction;

// Two showers every 19 quarter-hours. The cycle drifts across the six-hour day.
const forecast = [
  "clear", "wind", "rain", "clear", "fog", "clear", "clear", "wind", "clear", "fog", "wind",
  "rain", "clear", "clear", "wind", "clear", "fog", "clear", "wind",
] as const;
export function weatherAt(ms: number) {
  const slot = Math.floor(ms / 900_000);
  return forecast[((slot % forecast.length) + forecast.length) % forecast.length];
}

export function feedingFactor(fish: string, food: string, ms: number) {
  switch (weatherAt(ms)) {
    case "rain": return fish === "trout" ? 1.3 : food === "insect" ? 1.15 : 1;
    case "wind": return food === "plankton" ? 1.15 : 1;
    case "fog": return food === "bottom" ? 1.12 : 1;
    default: return 1;
  }
}
