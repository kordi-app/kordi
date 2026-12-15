import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

// Camera-centred backdrop beyond the playable cliffs. Derive the waterline
// from the far plane so the coast emerges from the fog as the player climbs.
export function Headlands({ texture }: { texture: THREE.Texture }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    uCloud: { value: texture },
    uMist: { value: new THREE.Color() },
    uFar: { value: 150 },
  }), [texture]);
  useFrame(({ scene, camera }) => {
    const sky = material.current;
    if (!sky) return;
    if (scene.fog) sky.uniforms.uMist.value.copy(scene.fog.color);
    sky.uniforms.uFar.value = camera.far;
  });
  return (
    <mesh frustumCulled={false} renderOrder={100}>
      <boxGeometry />
      <shaderMaterial
        ref={material}
        side={THREE.BackSide}
        depthWrite={false}
        toneMapped={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vRay;
          void main() {
            vRay = position;
            vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
            gl_Position = clip.xyww;
          }
        `}
        fragmentShader={`
          varying vec3 vRay;
          uniform sampler2D uCloud;
          uniform vec3 uMist;
          uniform float uFar;
          void main() {
            vec3 ray = normalize(vRay);
            vec2 az = ray.xz / max(.001, length(ray.xz));
            float depth = -(mat3(viewMatrix) * ray).z;
            float aboveSea = ray.y + depth * (cameraPosition.y + .38) / uFar;
            vec2 uv = az * .54 + vec2(.13, 1.4) * ray.y;
            vec3 vapor = texture2D(uCloud, uv).rgb;
            vec3 wisps = texture2D(uCloud, uv * 2.7 + vapor.g * .2).rgb;
            float light = dot(vapor, vec3(.58, .14, .04)) + dot(wisps, vec3(.16,.06,.02));
            float breakInCloud = smoothstep(.26, .75, light - ray.y * .36);
            // The same fog colour drives the storm banks and the break of light.
            float day = smoothstep(.08, .34, uMist.g);
            vec3 glint = mix(vec3(1., 1.14, 1.27), vec3(1.96, 1.44, .83), day);
            vec3 tint = mix(vec3(.48, .61, .73), glint, breakInCloud);
            vec3 farCoast = texture2D(uCloud, az * .45).rgb;
            vec3 foreCoast = texture2D(uCloud, az * .86 + .22).rgb;
            float ridge = dot(farCoast, vec3(.29,.049,.018));
            float bluff = dot(foreCoast, vec3(.19,.03,.008));
            tint = mix(tint, vec3(.74,.81,.88), smoothstep(-.004,.004,ridge - aboveSea));
            tint = mix(tint, vec3(.46,.55,.59), smoothstep(-.003,.003,bluff - aboveSea));
            gl_FragColor = vec4(uMist * mix(vec3(1.), tint, smoothstep(.01,.14,aboveSea)), 1.);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}
