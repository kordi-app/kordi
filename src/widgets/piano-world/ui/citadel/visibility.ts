import * as THREE from "three";

// Section the view along the eye-to-character segment. Side and height are
// perpendicular distances in world units. A negative depth means scenery
// behind the player, including the masts when crossing the deck.
export const sightLine = /* glsl */ `
  uniform vec3 uWalker;
  vec4 sightLine(vec3 world) {
    vec3 rel = world - uWalker;
    vec3 eye = cameraPosition - uWalker;
    float run = max(.001, length(eye.xz));
    vec2 forward = eye.xz / run;
    float along = dot(rel.xz, forward);
    float side = dot(rel.xz, vec2(-forward.y, forward.x));
    float rise = eye.y - 1.1;
    vec2 axis = vec2(run, rise);
    float height = ((rel.y - 1.1) * run - along * rise) / length(axis);
    float depth = dot(vec2(along, rel.y - 1.1), axis) / dot(axis, axis);
    // Preserve the treads below the line of sight. Limit the slope for
    // shallow views so that an intervening wall can still be opened.
    float grade = clamp((eye.y - 3.) / run, 0., .5);
    // Keep all four varyings linear across large triangles and beams.
    return vec4(side, height, depth, rel.y - along * grade);
  }
`;

export const visibility = /* glsl */ `
  float keepVisibility(vec4 ray) {
    if (ray.z <= 0. || ray.z >= 1. || ray.w < .22) return 1.;
    // A foreground object's projected size grows as it nears the eye.
    // Shrink the opening in world units to keep it on the avatar in screen space.
    float radius = 1. - ray.z;
    float gap = length(ray.xy * vec2(.86, ray.y < 0. ? 1.01 : .7));
    return smoothstep(radius, radius * 1.14, gap);
  }
`;

// The shadow map follows the player. Feather its square boundary rather than
// letting individual paving stones switch from full shade to full sunlight.
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
  "directionalLightShadow.shadowIntensity",
  "directionalLightShadow.shadowIntensity * keepShadow",
);

// Only the local overhead view opens a room. Leave the collision surface,
// shadow pass and adjacent roofs alone.
const openRoof = /* glsl */ `
  vec3 origin = (modelMatrix * instanceMatrix[3]).xyz;
  vec3 offset = abs(uWalker - origin);
  if (cameraPosition.y > origin.y + 5.9 && offset.y < 3.85 &&
      offset.x < 3.24 && offset.z < 3.85) gl_Position = vec4(2., 2., 2., 1.);
`;

export function cutaway(mat: THREE.MeshStandardMaterial, player: THREE.Vector3, roof = false) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (roof ? ":roof" : ":keep");
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uWalker = { value: player };
    const varying = "varying vec4 vSection;\n";
    shader.vertexShader = sightLine + varying + shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vSection = sightLine((modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz);
      ${roof ? openRoof : ""}`,
    );
    shader.fragmentShader = visibility + varying + shader.fragmentShader
      .replace("#include <clipping_planes_fragment>", `
        #include <clipping_planes_fragment>
        float cover = keepVisibility(vSection);
        if (cover < 1.) {
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (cover <= grain) discard;
        }
      `)
      .replace("#include <lights_fragment_begin>", `
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vec2 fromCenter = abs(vDirectionalShadowCoord[0].xy - .5);
          float keepShadow = 1. - smoothstep(.33, .495, max(fromCenter.x, fromCenter.y));
        #endif
        ${lights}
      `);
  };
  return mat;
}
