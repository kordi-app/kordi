import { HALL_FRONT_PIER } from "../../engine/hall-pier";

export const SEA_MESH = { width: 700, depth: 600, step: 4 };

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

/** A decal samples the sea mesh's triangles, not a different approximation of the same waves. */
export const SEA_GRID_HEIGHT_GLSL = /* glsl */ `
  float seaMeshHeight(vec2 p, float time) {
    const vec2 halfSize = vec2(${SEA_MESH.width / 2}.0, ${SEA_MESH.depth / 2}.0);
    const float stepSize = ${SEA_MESH.step}.0;
    vec2 grid = (p + halfSize) / stepSize;
    vec2 q = floor(grid) * stepSize - halfSize;
    vec2 uv = fract(grid);
    float east = seaHeight(q + vec2(stepSize, 0.0), time);
    float south = seaHeight(q + vec2(0.0, stepSize), time);
    // PlaneGeometry's triangles meet between the east and south corners.
    if (uv.x + uv.y <= 1.0) {
      return east * uv.x + south * uv.y + seaHeight(q, time) * (1.0 - uv.x - uv.y);
    }
    return east * (1.0 - uv.y) + south * (1.0 - uv.x)
      + seaHeight(q + vec2(stepSize), time) * (uv.x + uv.y - 1.0);
  }
`;
