"use client";

import { worldNow } from "../../world-clock";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { hash } from "../../engine/island";
import { SEA } from "../../engine/water";
import { skyAt } from "../../engine/day-night";
import { quality } from "../quality";
import { PIANO_SURF_PHASE_GLSL } from "./piano-surf";
import { SEA_SURFACE_GLSL } from "./sea-surface";
import type { SurfImpact } from "./surf-contact";
import { excludeFromWaterReflection } from "./water-reflection";

const VERTEX = /* glsl */ `
  attribute vec3 aImpact;
  attribute vec3 aSeed;
  uniform float uTime;
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_vertex>
  ${PIANO_SURF_PHASE_GLSL}
  ${SEA_SURFACE_GLSL}
  void main() {
    vec2 origin = aImpact.xy;
    float strength = surfSet(origin, uTime);
    float phase = surfPhase(origin, uTime);
    float seconds = fract(phase / 6.2831853) * 5.10828;
    float elapsed = seconds - (0.025 + aSeed.x * 0.15);
    float life = 0.30 + aSeed.y * 0.31;
    float t = clamp(elapsed / life, 0.0, 1.0);
    float fan = aSeed.z * 2.0 - 1.0;
    vec2 water = origin + vec2(fan * (0.28 + 0.95 * t), 0.11 + (0.21 + aSeed.y * 0.46) * t) * sqrt(aImpact.z);
    float arch = 4.0 * t * (1.0 - t) * (0.11 + 0.23 * aSeed.y) * strength * sqrt(aImpact.z);
    float y = ${SEA.level.toFixed(2)} + seaHeight(water, uTime) + arch + 0.018;
    vec4 mvPosition = modelViewMatrix * vec4(water.x, y, water.y, 1.0);
    float size = mix(0.018, 0.045, aSeed.x);
    mvPosition.xy += position.xy * vec2(size, size * (1.0 + 0.85 * abs(1.0 - 2.0 * t)));
    gl_Position = projectionMatrix * mvPosition;
    vUv = uv;
    vAlpha = smoothstep(0.0, 0.11, t) * (1.0 - smoothstep(0.57, 1.0, t)) * strength * 0.72;
    #include <fog_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uLight;
  varying vec2 vUv;
  varying float vAlpha;
  #include <fog_pars_fragment>
  void main() {
    float alpha = (1.0 - smoothstep(0.25, 0.5, length(vUv - 0.5))) * vAlpha;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(vec3(0.83, 0.94, 0.98) * uLight, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function droplets(impacts: readonly SurfImpact[]) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setAttribute("uv", quad.getAttribute("uv"));
  quad.dispose();
  const perImpact = quality.tier === "high" ? 14 : 7;
  const origins = new Float32Array(impacts.length * perImpact * 3);
  const seeds = new Float32Array(origins.length);
  impacts.forEach(({ x, z, size }, i) => {
    for (let j = 0; j < perImpact; j++) {
      const n = i * perImpact + j;
      origins.set([x, z, size], n * 3);
      seeds.set([hash(n, 433), hash(n, 434), hash(n, 435)], n * 3);
    }
  });
  geometry.setAttribute("aImpact", new THREE.InstancedBufferAttribute(origins, 3));
  geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));
  geometry.instanceCount = impacts.length * perImpact;
  // The shader positions the instances, so cull against the coast, not the source quad.
  const bounds = new THREE.Box3();
  for (const { x, z } of impacts) bounds.expandByPoint(new THREE.Vector3(x, SEA.level, z));
  geometry.boundingSphere = bounds.expandByScalar(2).getBoundingSphere(new THREE.Sphere());
  return geometry;
}

export function SurfSpray({ impacts }: { impacts: readonly SurfImpact[] }) {
  const mesh = useRef<THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>>(null);
  const reduced = useRef(false);
  const geometry = useMemo(() => droplets(impacts), [impacts]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uLight: { value: 1 } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: true,
  }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => { reduced.current = motion.matches; };
    apply();
    motion.addEventListener("change", apply);
    return () => motion.removeEventListener("change", apply);
  }, []);
  useFrame(({ clock }) => {
    const node = mesh.current;
    if (!node) return;
    node.visible = !reduced.current;
    if (!node.visible) return;
    const { uniforms } = node.material;
    const time = clock.getElapsedTime();
    if (Math.floor(time * 4) !== Math.floor(uniforms.uTime.value * 4)) {
      uniforms.uLight.value = 1 - skyAt(worldNow()).night * 0.55;
    }
    uniforms.uTime.value = time;
  });
  return <group ref={excludeFromWaterReflection}><mesh ref={mesh} geometry={geometry} material={material} /></group>;
}
