/** Head-on coordinates in Kordi's model units. The bag icon and the face paint share this layout. */
export const FACE_DESIGN = {
  ink: "#382a24",
  light: "#f5e6d8",
  blush: "#efa49d",
  cheek: { x: 0.325, y: 0.856, rx: 0.081, ry: 0.059, opacity: 0.78 },
  eye: { x: 0.190, y: 0.948, rx: 0.074, ry: 0.081, tilt: 0.040, sparkle: 1.13 },
  glint: { x: 0.019, y: 0.025, rx: 0.019, ry: 0.016 },
  star: { x: -0.023, y: -0.024, rx: 0.011, ry: 0.010 },
  sleepy: { rx: 0.073, ry: 0.013, tilt: -0.12 },
  happy: { radius: 0.060, center: -0.054, cutoff: 0.018, stroke: 0.028 },
  mouth: { y: 0.904, radius: 0.046, squash: 1.38, stroke: 0.018 },
} as const;
