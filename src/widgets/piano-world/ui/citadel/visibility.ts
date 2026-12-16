import * as THREE from "three";

// Interpolate distances to the eye-to-avatar line. The radius shrinks
// toward the eye so the opening has a steady size on screen.
export const sightLine = /* glsl */ `
  uniform vec3 uWalker;
  vec4 sightLine(vec3 world) {
    vec3 rel = world - uWalker;
    vec3 eye = cameraPosition - uWalker;
    float run = max(.001, length(eye.xz));
    vec2 axis = eye.xz / run;
    float t = dot(rel.xz, axis) / run;
    float side = dot(rel.xz, vec2(-axis.y, axis.x));
    return vec4(side, rel.y - mix(1.3, eye.y, t), 1. - t, rel.y);
  }
`;

export const visibility = /* glsl */ `
  float keepVisibility(vec4 ray) {
    // Keep the walking surface and all scenery beyond the player.
    if (ray.z <= 0. || ray.z >= 1. || ray.w < .08) return 1.;
    float gap = length(ray.xy * vec2(.88, .73));
    return smoothstep(1.55 * ray.z, 2.75 * ray.z, gap);
  }
`;

// The shadow map follows the player. Feather its square boundary rather than
// letting individual paving stones switch from full shade to full sunlight.
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
  "directionalLightShadow.shadowIntensity",
  "directionalLightShadow.shadowIntensity * keepShadow",
);

export function keepSurface(player: THREE.Vector3, mat: THREE.MeshStandardMaterial) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + ":keep-surface";
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.uniforms.uWalker = { value: player };
    const varying = "varying vec4 vKeepRay;\n";
    shader.vertexShader = sightLine + varying + shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
       vKeepRay = sightLine((modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz);`,
    );
    // Dither in screen space. Instanced walls stay opaque in the depth and shadow passes.
    shader.fragmentShader = visibility + varying + shader.fragmentShader.replace("#include <clipping_planes_fragment>", `
      #include <clipping_planes_fragment>
      float opacityHere = keepVisibility(vKeepRay);
      if (opacityHere < 1.) {
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (opacityHere <= grain) discard;
      }
    `).replace("#include <lights_fragment_begin>", `
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec2 fromCenter = abs(vDirectionalShadowCoord[0].xy - .5);
        float keepShadow = 1. - smoothstep(.33, .495, max(fromCenter.x, fromCenter.y));
      #endif
      ${lights}
    `);
  };
  return mat;
}
