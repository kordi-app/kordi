import { HALL_FRONT_PIER } from "../../engine/hall-pier";

/** Height shared by the ocean surface and the fish silhouettes drawn on it. */
export const SEA_SURFACE_GLSL = /* glsl */ `
  float pianoBay(vec2 p) {
    vec2 fromPier = p - vec2(${HALL_FRONT_PIER.x.toFixed(2)}, ${HALL_FRONT_PIER.z.toFixed(2)});
    return 1.0 - smoothstep(16.0, 36.0, length(fromPier));
  }

  // Height and its x/z slopes, so the bay's highlights travel with the waves.
  vec3 pianoBayWaves(vec2 p, float time) {
    vec2 incoming = vec2(0.08, 0.33);
    vec2 diagonal = vec2(-0.22, 0.38);
    float a = dot(p, incoming) + time * 0.34;
    float b = dot(p, diagonal) + time * 0.43;
    return vec3(0.057 * sin(a) + 0.019 * sin(b),
      0.057 * cos(a) * incoming + 0.019 * cos(b) * diagonal);
  }

  float seaHeight(vec2 p, float time) {
    float bay = pianoBay(p);
    float openWater = sin(p.x * 0.18 + time * 0.9) * 0.12
                    + sin(p.y * 0.23 - time * 1.1) * 0.10
                    + sin((p.x + p.y) * 0.4 + time * 1.7) * 0.04;
    return mix(openWater, pianoBayWaves(p, time).x, bay);
  }
`;
