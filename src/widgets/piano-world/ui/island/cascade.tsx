"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { skyAt } from "../../engine/day-night";
import { useBuilt } from "./shared";
import { cascadeProfile } from "./cascade-shape";
import { passageWeight } from "./harp-camera";

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
const NOISE = /* glsl */ `
  float randomCell(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(randomCell(i), randomCell(i+vec2(1,0)), u.x),
               mix(randomCell(i+vec2(0,1)), randomCell(i+vec2(1,1)), u.x),u.y);
  }
`;
const FALL = /* glsl */ `
  uniform float uPassage;
  uniform float uTime;
  uniform float uLight;
  uniform vec3 uWater;
  uniform vec3 uFoam;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  ${NOISE}
  void main() {
    float x = vUv.x, t = 1.0 - vUv.y;
    float time = uTime;
    // Square-root travel coordinate makes streaks descend faster the farther they fall.
    float travel = 4.0 * sqrt(t + 0.13);
    float bend = 0.013 * sin(t * 12.0 + x * 21.0) + 0.009 * sin(t * 28.0 - time * 1.9);
    float split = noise(vec2((x + bend) * 12.0, t * 2.8));
    float folds = noise(vec2((x + bend) * 35.0, travel * 2.0 - time * 4.2));
    float threads = noise(vec2((x + bend) * 105.0, travel * 5.1 - time * 11.0));
    float lip = 1.0 - smoothstep(0.0, 0.14, t);
    float foot = smoothstep(0.69, 0.98, t);
    float white = clamp(smoothstep(0.22, 0.98, split * 0.49 + folds * 0.47 + threads * 0.27)
                  + lip * 0.17 + foot * 0.29, 0.0, 1.0);
    float edge = smoothstep(0.008, 0.094, 0.5 - abs(x - 0.5) + bend);
    float alpha = edge * clamp(0.34 + split * 0.40 + white * 0.30, 0.0, 0.98) * (1.0 - 0.32 * smoothstep(0.94, 1.0, t));
    // Open the centre of the curtain, retaining a fringe of water on the rocks.
    alpha *= mix(1.0, 0.044, uPassage * (1.0 - smoothstep(.29, .5, abs(x-.5))));
    gl_FragColor = vec4(mix(uWater, uFoam, white) * uLight, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
const IMPACT = /* glsl */ `
  uniform float uTime;
  uniform float uLight;
  uniform vec3 uFoam;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  ${NOISE}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float radius = length(vec2(p.x, p.y + 0.14));
    float grain = noise(vec2(p.x * 19.0, p.y * 15.0 - uTime * 2.7));
    float crest = sin(radius * 34.0 - uTime * 6.7 + grain * 3.1 + sin(p.x * 13.0) * 0.72);
    float wash = (1.0 - smoothstep(0.04, 0.68, radius)) * smoothstep(0.13, 0.78, grain);
    float ripples = smoothstep(0.71, 0.98, crest) * smoothstep(0.15, 0.51, radius) * (1.0 - smoothstep(0.63, 0.99, radius));
    float alpha = (wash * 0.72 + ripples * mix(0.10, 0.42, grain)) * (1.0 - smoothstep(0.89, 1.0, length(p)));
    gl_FragColor = vec4(uFoam * uLight, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function waterfallGeometry(width: number, height: number) {
  const geometry = new THREE.PlaneGeometry(width, height, 24, 20);
  const positions = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < positions.count; i++) {
    const t = 1 - uv.getY(i), x = positions.getX(i);
    const shape = cascadeProfile(t);
    positions.setXYZ(i, x * shape.width, height * (1 - t),
      shape.forward + Math.sin(x * 7.6 + t * 4.0) * 0.055 + Math.sin(x * 2.2 - t * 7.4) * 0.07);
  }
  return geometry;
}

export function Cascade({ x, front, top, level, width, sheet, foam, player }: {
  player?: THREE.Vector3;
  x: number; front: number; top: number; level: number; width: number;
  sheet?: THREE.BufferGeometry; foam?: THREE.BufferGeometry;
}) {
  const geometry = useBuilt(() => waterfallGeometry(width, top + 0.34 - level));
  const foamGeometry = useBuilt(() => new THREE.PlaneGeometry(width * 1.13, 2.4).rotateX(-Math.PI / 2));
  const fallMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const foamMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const material = useBuilt(() => {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uLight: { value: 1 },
      uWater: { value: new THREE.Color("#4291a0") }, uFoam: { value: new THREE.Color("#e3f5ef") }, uPassage: { value: 0 },
    }]);
    return new THREE.ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: FALL,
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    });
  });
  const impact = useBuilt(() => {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uLight: { value: 1 }, uFoam: { value: new THREE.Color("#daf9ef") },
    }]);
    return new THREE.ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: IMPACT, transparent: true, depthWrite: false, fog: true,
    });
  });
  useFrame(({ clock }) => {
    const light = 1 - skyAt(Date.now()).night * 0.47;
    const fallUniforms = fallMesh.current?.material.uniforms;
    const foamUniforms = foamMesh.current?.material.uniforms;
    if (fallUniforms) {
      fallUniforms.uTime.value = clock.elapsedTime;
      fallUniforms.uPassage.value = player ? passageWeight(player) : 0;
      fallUniforms.uLight.value = light;
    }
    if (foamUniforms) {
      foamUniforms.uTime.value = clock.elapsedTime;
      foamUniforms.uLight.value = light;
    }
  });

  return <group>
    <mesh ref={fallMesh} geometry={sheet ?? geometry} material={material} position={[x, level - 0.015, front]} renderOrder={1} />
    <mesh ref={foamMesh} geometry={foam ?? foamGeometry} material={impact}
      position={[x, level + 0.018, front + cascadeProfile(1).forward + 0.43]} renderOrder={1.5} />
  </group>;
}
