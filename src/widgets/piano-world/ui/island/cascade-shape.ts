/** t measures distance down the falls, not time. The top bends over a lip and the foot kicks outward. */
export function cascadeProfile(t: number) {
  return {
    width: 0.97 + 0.11 * t + 0.025 * Math.sin(t * Math.PI * 2),
    forward: 0.05 + 0.42 * (1 - Math.exp(-t * 17)) + 0.58 * t ** 3,
  };
}
