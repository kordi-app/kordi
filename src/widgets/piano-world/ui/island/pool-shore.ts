/** Keep the visible pool and its foam on the same irregular shoreline. The
 * amplitudes are small enough that the existing water interaction still fits. */
const SWELLS = [
  { waves: 2, phase: 0.8, amplitude: 0.075 },
  { waves: 3, phase: -0.4, amplitude: 0.09 },
  { waves: 5, phase: 1.4, amplitude: 0.04 },
];

export function poolRadius(radius: number, angle: number) {
  return radius * (1 + SWELLS.reduce((sum, w) =>
    sum + w.amplitude * Math.cos(angle * w.waves + w.phase), 0));
}

export const POOL_PROFILE_GLSL = SWELLS.map(({ amplitude, waves, phase }) =>
  `+ ${amplitude} * cos(angle * ${waves.toFixed(1)} + (${phase}))`).join(" ");
