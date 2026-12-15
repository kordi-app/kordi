"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { worldNow } from "../../world-clock";
import { skyAt } from "../../engine/day-night";
import { useBuilt } from "./shared";
import { cascadeProfile } from "./cascade-shape";

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  #include <clipping_planes_pars_vertex>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec3 p = position;
    #ifdef FLOW
      float loose = smoothstep(0., .24, 1. - uv.y);
      p.x += .041 * sin(uv.x*24. + uv.y*8. + uTime*2.6) * loose;
      p.z += .07 * sin(uv.x*13. - uv.y*14. - uTime*3.7) * loose;
    #endif
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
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
  uniform float uTime;
  uniform float uLight;
  uniform vec3 uWater;
  uniform vec3 uFoam;
  varying vec2 vUv;
  #include <clipping_planes_pars_fragment>
  #include <fog_pars_fragment>
  ${NOISE}
  void main() {
    #include <clipping_planes_fragment>
    // The source stream shares a row of vertices with the lip. Blender maps the
    // upstream reach to v > 1, and the four free-falling ribbons to u >= 2.
    float upstream = max(vUv.y - 1.0, 0.0);
    if (upstream > 0. && !gl_FrontFacing) discard;
    float ribbon = step(1.5, vUv.x);
    float x = vUv.x - 2.0 * ribbon;
    float t = max(0.0, 1.0 - vUv.y);
    float time = uTime;
    float width = mix(1.0, .16, ribbon);
    float rim = min(x, 1.0 - x);
    float strand = x * width + ribbon * .37;
    float bend = .009 * sin(11.0*t + strand*17.0 + time*.8)
               + .006 * sin(23.0*t - time*2.6 + strand*36.0);
    float s = strand + bend;
    // Equal spacing in travel time stretches the streaks as the water accelerates.
    float travel = 4.2 * (sqrt(t + .055) - sqrt(.055)) - upstream * 4.0;
    float current = travel - time * 1.88;
    float split = noise(vec2(s * 11.0, travel*.57));
    float folds = noise(vec2(s * 39.0, current*1.94));
    float silk = noise(vec2(s * 103.0, current*5.6));
    float lip = 1.0 - smoothstep(.0,.105,t + upstream);
    float foot = smoothstep(.72,.995,t);
    float white = smoothstep(.37,.91,.36*split+.47*folds+.30*silk);
    float bubbles = noise(vec2(s*94., current*26.));
    white += .14 * smoothstep(.48,.91,bubbles) * (lip + foot + .22);
    float sparkle = smoothstep(.74,.95,silk)*smoothstep(.48,.88,folds);
    float aeration = clamp(white*.84 + lip*.36 + foot*.42 + ribbon*.26,0.,1.);
    vec3 deep = uWater * mix(.64, 1.25, split);
    vec3 tint = mix(deep,uFoam,aeration) + sparkle*.24;
    float edge = smoothstep(.0, mix(.054,.31,ribbon),rim + bend / width - .012);
    float alpha = edge * mix(.80+.19*white, .23+.66*white, ribbon);
    if (upstream > 0.) {
      float riffle = noise(vec2(x*15.0+split, upstream*51.+time*7.));
      float lace = smoothstep(.62,.84,riffle*.64+folds*.36);
      vec3 spring = mix(uWater*.63, vec3(.12,.66,.61), .18+.73*split);
      tint = mix(tint,mix(spring,uFoam,lace*.73+.4*smoothstep(.38,.5,abs(x-.5))),
                 smoothstep(0.,.13,upstream));
      alpha = mix(alpha,.96,smoothstep(0.,.04,upstream));
    }
    alpha *= 1.0 - .35 * smoothstep(.95,1.,t);
    // A permanent split in the lower stream marks the passage from either side.
    alpha *= 1. - .64 * smoothstep(.63,.89,t) * (1.-smoothstep(.08,.35,abs(x-.5)));
    gl_FragColor = vec4(tint * uLight, alpha);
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
  #include <clipping_planes_pars_fragment>
  #include <fog_pars_fragment>
  ${NOISE}
  void main() {
    #include <clipping_planes_fragment>
    vec2 p = vUv * 2.0 - 1.0;
    float radius = length(vec2(p.x, p.y + 0.14));
    float grain = noise(vec2(p.x * 19.0, p.y * 15.0 - uTime * 2.7));
    float crest = sin(radius * 34.0 - uTime * 6.7 + grain * 3.1 + sin(p.x * 13.0) * 0.72);
    float wash = (1.0 - smoothstep(0.04, 0.68, radius)) * smoothstep(0.13, 0.78, grain);
    float ripples = smoothstep(0.71, 0.98, crest) * smoothstep(0.15, 0.51, radius) * (1.0 - smoothstep(0.63, 0.99, radius));
    float churn = 1. - smoothstep(.0,.48,abs(p.y+.32)+.63*pow(abs(p.x),5.)+grain*.17);
    float alpha = (churn * .91 + wash * 0.77 + ripples * mix(0.10, 0.42, grain)) * (1.0 - smoothstep(0.89, 1.0, length(p)));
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

export function Cascade({ x, front, top, level, width, sheet, foam }: {
  x: number; front: number; top: number; level: number; width: number;
  sheet?: THREE.BufferGeometry; foam?: THREE.BufferGeometry;
}) {
  const geometry = useMemo(() => sheet ?? waterfallGeometry(width, top + .34 - level), [sheet, width, top, level]);
  const foamGeometry = useMemo(() => foam ?? new THREE.PlaneGeometry(width * 1.13, 2.4).rotateX(-Math.PI / 2), [foam, width]);
  useEffect(() => {
    if (!sheet) return () => geometry.dispose();
  }, [sheet, geometry]);
  useEffect(() => {
    if (!foam) return () => foamGeometry.dispose();
  }, [foam, foamGeometry]);
  const material = useBuilt(() => {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uLight: { value: 1 },
      uWater: { value: new THREE.Color("#288eae") }, uFoam: { value: new THREE.Color("#ecffff") },
    }]);
    return new THREE.ShaderMaterial({
      clipping: true,
      uniforms, defines: { FLOW: 1 }, vertexShader: VERTEX, fragmentShader: FALL,
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    });
  });
  const impact = useBuilt(() => {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uLight: { value: 1 }, uFoam: { value: new THREE.Color("#daf9ef") },
    }]);
    return new THREE.ShaderMaterial({
      clipping: true,
      uniforms, vertexShader: VERTEX, fragmentShader: IMPACT, transparent: true, depthWrite: false, fog: true,
    });
  });
  const fallMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const foamMesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  const lastLight = useRef(-Infinity);
  useFrame(({ clock }) => {
    const fall = fallMesh.current?.material.uniforms;
    const foam = foamMesh.current?.material.uniforms;
    if (!fall || !foam) return;
    const now = clock.elapsedTime;
    fall.uTime.value = foam.uTime.value = now;
    if (now - lastLight.current >= .25) {
      lastLight.current = now;
      fall.uLight.value = foam.uLight.value = 1 - skyAt(worldNow()).night * .47;
    }
  });

  return <group>
    <mesh ref={fallMesh} geometry={geometry} material={material} position={[x, level - 0.015, front]} renderOrder={1} />
    <mesh ref={foamMesh} geometry={foamGeometry} material={impact}
      position={[x, level + 0.018, front + cascadeProfile(1).forward + 0.43]} renderOrder={1.5} />
  </group>;
}
