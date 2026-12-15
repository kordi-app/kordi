import * as THREE from "three";

// One batch of soft haloes for the lantern glass. Keep depth testing so a
// distant lamp can't shine through a rampart or the player.
export function lamplight(lamps: THREE.Matrix4[], player: THREE.Vector3) {
  const geometry = new THREE.PlaneGeometry();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uWalker: { value: player } },
    vertexShader: `
      uniform vec3 uWalker;
      varying vec2 vOffset;
      varying float vGain;
      void main(){
        vec4 center = modelMatrix * instanceMatrix[3];
        vec4 eye = viewMatrix * center;
        vec3 rel = center.xyz - uWalker;
        vec2 front = normalize(cameraPosition.xz - uWalker.xz);
        float ahead = dot(rel.xz, front);
        float side = abs(dot(rel.xz, vec2(-front.y,front.x)));
        vGain = 1. - smoothstep(27.,78.,-eye.z);
        if (rel.y > 0. && ahead > 0. && side < 1.6 + ahead) vGain = 0.;
        if (rel.y > 2.5 && rel.y < 14. && ahead > -4. && side < 5.5) vGain = 0.;
        vOffset = position.xy * 2.;
        // Move the halo beyond the thickness of the glass and its bevel.
        eye.z += .38;
        eye.xy += vOffset * 1.9;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      varying vec2 vOffset;
      varying float vGain;
      void main(){
        float d = length(vOffset);
        float glow = max(0., exp(-4.6 * d) - .011);
        gl_FragColor = vec4(1., .54, .14, vGain * glow * .66);
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, lamps.length);
  lamps.forEach((pose, i) => mesh.setMatrixAt(i, pose));
  mesh.computeBoundingSphere();
  return { mesh, dispose() { geometry.dispose(); material.dispose(); } };
}
