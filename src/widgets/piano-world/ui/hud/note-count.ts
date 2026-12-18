/** Count only confirmed gains, from the last number the player saw. */
export function noteCountAt(from: number, to: number, elapsed: number) {
  if (to <= from) return to;
  const duration = Math.min(900, 280 + 125 * Math.log10(to - from + 1));
  const progress = Math.min(1, Math.max(0, elapsed / duration));
  return to - Math.round((to - from) * (1 - progress) ** 2);
}
