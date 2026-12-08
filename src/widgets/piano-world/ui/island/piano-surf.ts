import { SEA } from "../../engine/water";

/** Travelling fronts slow and bend as the depth closes up. Shared by water, wet sand, and spray. */
export const PIANO_SURF_PHASE_GLSL = /* glsl */ `
  float surfPhase(vec2 p, float time) {
    float d = max(-1.8, p.y - ${SEA.zMax.toFixed(2)});
    float travel = 2.15 * log(1.0 + 0.32 * d) + 0.19 * d;
    float bend = 0.45 * sin(p.x * 0.17 + d * 0.13) + 0.16 * sin(p.x * 0.41 - d * 0.24);
    return time * 1.23 + travel + bend + p.x * 0.03;
  }

  vec2 surfPhaseSlope(vec2 p) {
    float d = p.y - ${SEA.zMax.toFixed(2)};
    float a = 0.45 * cos(p.x * 0.17 + d * 0.13);
    float b = 0.16 * cos(p.x * 0.41 - d * 0.24);
    return vec2(a * 0.17 + b * 0.41 + 0.03, 0.688 / (1.0 + 0.32 * d) + 0.19 + a * 0.13 - b * 0.24);
  }

  float surfSet(vec2 p, float time) {
    return 0.60 + 0.40 * (0.5 + 0.5 * sin(time * 0.36 + p.x * 0.29 + p.y * 0.10));
  }
`;
