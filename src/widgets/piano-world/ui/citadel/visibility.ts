import * as THREE from "three";

// The shadow map follows the player. Feather its square boundary rather than
// letting individual paving stones switch from full shade to full sunlight.
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
  "directionalLightShadow.shadowIntensity",
  "directionalLightShadow.shadowIntensity * keepShadow",
);

export function softenShadows(mat: THREE.MeshStandardMaterial) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + ":keep-shadow";
  mat.onBeforeCompile = (shader, renderer) => {
    compile.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", `
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec2 fromCenter = abs(vDirectionalShadowCoord[0].xy - .5);
        float keepShadow = 1. - smoothstep(.33, .495, max(fromCenter.x, fromCenter.y));
      #endif
      ${lights}
    `);
  };
  return mat;
}
