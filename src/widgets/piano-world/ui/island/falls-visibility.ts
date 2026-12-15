import type { MeshStandardMaterial, Vector3 } from "three";

/** Cut a small sight line through foreground rock, branches or decking.
 * The local player's position is live. Other players, physics, the supporting
 * surface and the shadow pass are untouched. No CPU mesh scans per frame. */
export function clearFallsView(material: MeshStandardMaterial, player?: Vector3) {
  if (!player) return material;
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ":falls-view";
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.uFallsPlayer = { value: player };
    shader.vertexShader = "uniform vec3 uFallsPlayer; varying vec4 vFallsFocus;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", /* glsl */ `
        #include <project_vertex>
        vFallsFocus.xyz = -(viewMatrix * vec4(uFallsPlayer + vec3(0., 1.12, 0.), 1.)).xyz;
        vFallsFocus.w = dot(mvPosition.xyz + vFallsFocus.xyz, viewMatrix[1].xyz) + 1.12;
      `);
    shader.fragmentShader = "varying vec4 vFallsFocus;\n" + shader.fragmentShader.replace(
      "#include <clipping_planes_fragment>", /* glsl */ `
        #include <clipping_planes_fragment>
        if (vFallsFocus.w > .06 && vFallsFocus.z > vViewPosition.z + .58) {
          vec2 delta = vViewPosition.xy * (vFallsFocus.z / vViewPosition.z) - vFallsFocus.xy;
          float fade = smoothstep(1.32, 2.05, length(delta));
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (fade < grain) discard;
        }
      `);
  };
  return material;
}
