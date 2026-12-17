/** The sand and the surf share this signed shoreline. The displacement is
 * purely visual and stays beyond the walkable island's bounds. */
export const BEACH_SHORE_GLSL = /* glsl */ `
  float coastDistance(vec2 world, vec4 coast) {
    vec2 halfSize = vec2(coast.x, (coast.z - coast.y) * 0.5);
    vec2 centre = vec2(0.0, (coast.y + coast.z) * 0.5);
    vec2 rel = world - centre;
    vec2 q = abs(rel) - halfSize + coast.w;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - coast.w;
  }

  float beachShore(vec2 world, vec4 coast) {
    vec2 halfSize = vec2(coast.x, (coast.z - coast.y) * 0.5);
    vec2 rel = world - vec2(0.0, (coast.y + coast.z) * 0.5);
    float signedDistance = coastDistance(world, coast);
    float along = mix(rel.x, rel.y, smoothstep(-0.15, 0.15, abs(rel.x) / halfSize.x - abs(rel.y) / halfSize.y));
    float scallops = 0.32 * sin(along * 0.19) + 0.21 * sin(along * 0.43 + 1.3) + 0.10 * sin(along * 0.94 + 0.8);
    return signedDistance + 0.72 + scallops;
  }
`;
