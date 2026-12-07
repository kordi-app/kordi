// Two syncopated patterns over a steady four-on-the-floor. Times are in milliseconds.
export const DJ_BEAT = 500;
export const DJ_WINDOW = 230;
export const DJ_PERFECT = 100;
export const DJ_LEAD = 2000;
export const DJ_DURATION = DJ_LEAD + 24 * DJ_BEAT;
const riffs = [[0, 1, 2, 3], [0, 1.5, 2.5, 3.5], [0, 0.5, 1.5, 3]];
export const DJ_CUES = [0, 0, 1, 0, 2, 1].flatMap((riff, bar) =>
  riffs[riff].map((beat) => DJ_LEAD + (bar * 4 + beat) * DJ_BEAT),
);

export function judgeDjHit(elapsed: number, claimed: ReadonlySet<number>) {
  let best = -1;
  let distance = DJ_WINDOW + 1;
  for (let i = 0; i < DJ_CUES.length; i++) {
    const delta = Math.abs(elapsed - DJ_CUES[i]);
    if (delta <= DJ_WINDOW && delta < distance && !claimed.has(i)) {
      best = i;
      distance = delta;
    }
  }
  return best < 0 ? null : { index: best, perfect: distance <= DJ_PERFECT };
}
