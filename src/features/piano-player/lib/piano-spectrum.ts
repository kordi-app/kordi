// Blackman-windowed spectrum. Interpolate peaks in dB to resolve pitches
// between FFT bins, especially adjacent notes around middle C.
export function pianoNotes(bins: Float32Array, binHz: number): number[] {
  const peaks: { hz: number; midi: number; db: number }[] = [];
  let loudest = -Infinity;
  for (let i = Math.ceil(76 / binHz); i < bins.length - 1 && i * binHz < 1100; i++) {
    const db = bins[i], left = bins[i - 1], right = bins[i + 1];
    if (db < -70 || db <= left || db < right) continue;
    const offset = .5 * (left - right) / (left + right - 2 * db);
    const hz = (i + (Number.isFinite(offset) ? offset : 0)) * binHz;
    const pitch = 69 + 12 * Math.log2(hz / 440);
    const midi = Math.round(pitch);
    if (Math.abs(pitch - midi) > .4) continue;
    peaks.push({ hz, midi, db });
    loudest = Math.max(loudest, db);
  }
  if (loudest < -58) return [];

  const tones: typeof peaks = [];
  for (const peak of peaks) {
    if (peak.db < loudest - 22) continue;
    // The third and fifth partials of a single key can mimic a major triad.
    if (tones.some(tone => {
      const ratio = peak.hz / tone.hz;
      return ratio > 1.95 && Math.abs(ratio - Math.round(ratio)) < .018 * ratio;
    })) continue;
    tones.push(peak);
  }
  if (tones.length < 3 || tones.length > 5) return [];
  return tones.map(tone => tone.midi);
}
