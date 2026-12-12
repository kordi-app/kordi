import * as THREE from "three";
import { SWIM_STYLE } from "../../fishing-water";
import { SEA_GRID_HEIGHT_GLSL, SEA_SURFACE_GLSL } from "../island/sea-surface";

const shadowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uStream;
  attribute vec2 fishMark;
  attribute float fishOpacity;
  attribute float fishForm;
  attribute float fishSwim;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vMark;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying vec2 vWaterXZ;
  ${SEA_SURFACE_GLSL}
  ${SEA_GRID_HEIGHT_GLSL}
  void main() {
    vUv = uv;
    vFishOpacity = fishOpacity;
    vMark = fishMark;
    vForm = fishForm;
    vSwim = fishSwim;
    vSwimPhase = dot(instanceMatrix[3].xz, vec2(0.55, 0.83));
    vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
    vec4 world = modelMatrix * instancePosition;
    vWaterXZ = world.xz;
    // Follow the ocean grid itself so the sea can't intermittently cover the decal.
    if (uStream < 0.5) world.y += seaMeshHeight(world.xz, uTime);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const shadowFragment = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uStream;
  uniform vec3 uInk;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vMark;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying vec2 vWaterXZ;

  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.62, 1.12);
    float phase = dot(vWaterXZ, vec2(2.4, 4.1));
    float ripple = sin(phase - uTime * 2.1) * uMotion;
    float tail = smoothstep(-0.09, 0.43, -p.y);
    float style = floor(vSwim + 0.5);
    float beat = vSwimPhase + uTime * 5.6;
    float amplitude = 0.044;
    p.x += ripple * 0.012;
    if (style == ${SWIM_STYLE.dart}.0) {
      beat = vSwimPhase + uTime * 10.5;
      // Tiny fish paddle in short spurts rather than beating in sync.
      amplitude = mix(0.022, 0.074, pow(0.5 + 0.5 * sin(uTime * 2.8 + vSwimPhase), 2.0));
    } else if (style == ${SWIM_STYLE.sweep}.0) {
      beat = vSwimPhase + uTime * 3.3;
      amplitude = 0.075;
    } else if (style == ${SWIM_STYLE.surge}.0) {
      beat = vSwimPhase + uTime * 7.5;
      amplitude = mix(0.025, 0.061, pow(0.5 + 0.5 * cos(uTime * 1.9 + vSwimPhase), 2.0));
    } else if (style == ${SWIM_STYLE.hover}.0) {
      beat = vSwimPhase + uTime * 3.8;
      amplitude = 0.024;
    }
    if (style == ${SWIM_STYLE.slither}.0) {
      // A wave runs along the entire eel, building from head to tail.
      float spine = smoothstep(-0.32, 0.35, -p.y);
      p.x += sin(vSwimPhase + uTime * 4.5 + p.y * 15.0) * mix(0.017, 0.074, spine) * uMotion;
    } else if (style == ${SWIM_STYLE.ray}.0) {
      // Rays flap their wings in waves and steer with a much softer tail motion.
      float wing = smoothstep(0.04, 0.29, abs(p.x));
      float flap = sin(vSwimPhase + uTime * 3.5 - abs(p.x) * 8.0);
      p.y += flap * wing * 0.052 * uMotion;
      p.x *= 1.0 + (0.5 + 0.5 * flap) * wing * 0.15 * uMotion;
      p.x += tail * sin(beat + p.y * 5.0) * 0.027 * uMotion;
    } else {
      p.x += tail * sin(beat + p.y * 6.0) * amplitude * uMotion;
    }

    vec2 bodySize = vec2(0.147, 0.263);
    if (vForm > 0.5 && vForm < 1.5) bodySize = vec2(0.065, 0.34);
    if (vForm > 1.5 && vForm < 2.5) bodySize = vec2(0.098, 0.31);
    if (vForm > 2.5 && vForm < 3.5) bodySize = vec2(0.17, 0.21);
    if (vForm > 3.5 && vForm < 4.5) bodySize = vec2(0.074, 0.22);
    if (vForm > 5.5 && vForm < 6.5) bodySize = vec2(0.128, 0.294);
    if (vForm > 7.5 && vForm < 8.5) bodySize = vec2(0.100, 0.302);
    if (vForm > 8.5 && vForm < 9.5) bodySize = vec2(0.067, 0.286);
    if (vForm > 9.5) bodySize = vec2(0.166, 0.22);
    float body = length((p - vec2(0.0, 0.10)) / bodySize);
    float peduncle = length((p - vec2(0.0, -0.16)) / vec2(0.046, 0.16));
    float finWidth = mix(0.025, 0.110, smoothstep(0.20, 0.40, -p.y));
    float fin = max(abs(p.x) / finWidth, max((p.y + 0.19) / 0.055,
      (-p.y - abs(p.x) * 0.45) / 0.36));
    float edge = min(min(body, peduncle), fin);
    if (vForm > 1.5 && vForm < 2.5) {
      float ridge = max(abs(p.x - 0.103) / 0.052 + (p.y - 0.055) * 2.6, abs(p.y - 0.055) / 0.138);
      edge = min(edge, ridge);
    }
    if (vForm > 2.5 && vForm < 3.5) {
      float wing = abs(p.x) / 0.27 + abs(p.y - 0.065 + abs(p.x) * 0.28) / 0.20;
      edge = min(edge, wing);
    }
    if (vForm > 3.5 && vForm < 4.5) {
      float head = length((p - vec2(0.047, 0.247)) / vec2(0.082, 0.088));
      float hook = length((p - vec2(-0.036, -0.13)) / vec2(0.062, 0.10));
      edge = min(body, min(head, hook));
    }
    if (vForm > 4.5 && vForm < 5.5) {
      float claw = length((vec2(abs(p.x), p.y) - vec2(0.129, 0.27)) / vec2(0.063, 0.12));
      edge = min(edge, claw);
    }
    if ((vForm > 5.5 && vForm < 6.5) || (vForm > 7.5 && vForm < 8.5)) {
      // Long body with swept fins, and the shovel-shaped head for hammerheads.
      float swept = abs(abs(p.x) - 0.108) / 0.107
        + abs(p.y - 0.086 + abs(p.x) * 0.83) / 0.092;
      edge = min(edge, swept);
      if (vForm > 7.5) {
        float hammer = length((p - vec2(0.0, 0.323)) / vec2(0.215, 0.067));
        edge = min(edge, hammer);
      }
    }
    if (vForm > 6.5 && vForm < 7.5) {
      float bend = 0.040 * sin(p.y * 12.0 + phase * 0.12);
      edge = length(vec2((p.x - bend) / 0.043, (p.y - 0.025) / 0.437));
    }
    if (vForm > 8.5 && vForm < 9.5) {
      float bill = length((p - vec2(0.0, 0.357)) / vec2(0.022, 0.15));
      edge = min(edge, bill);
    }
    if (vForm > 9.5) {
      // Rays have a full-width disc and whip tail, unlike the flying fish's short wings.
      float manta = step(10.5, vForm);
      float span = abs(p.x);
      float wing = span / mix(0.253, 0.294, manta)
        + abs(p.y - 0.105 + span * mix(0.30, 0.54, manta)) / 0.205;
      float whip = length(vec2((p.x + 0.012) / 0.022, (p.y + 0.225) / mix(0.27, 0.21, manta)));
      edge = min(body, min(wing, whip));
    }
    float silhouette = 1.0 - smoothstep(0.64, 1.20, edge);
    float opacity = mix(0.46, 0.49, uStream) * (0.93 + 0.07 * ripple);
    vec3 ink = vMark.x > 1.5 ? vec3(.68,.85,.96) : vMark.x > .5 ? vec3(.98,.53,.08) : uInk;
    float cover = smoothstep(vMark.y - .08, vMark.y + .08, p.y);
    gl_FragColor = vec4(ink, silhouette * opacity * vFishOpacity * cover);
    if (vForm < -.5) {
      float grains = .67 + .33*sin(95.0*p.x + phase)*cos(79.0*p.y);
      gl_FragColor = vec4(.82,.64,.35, (1.0-smoothstep(.02,.3,length(p)))*grains*vFishOpacity);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const SHADOW_CAP = 80;

export function createShadowLayer() {
  // Small triangles keep each silhouette close to the waves. The four shader
  // attributes share one dynamic upload, independent of the instance transforms.
  const geometry = new THREE.PlaneGeometry(.62, 1.12, 6, 10).rotateX(Math.PI / 2);
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(SHADOW_CAP * 5), 5)
    .setUsage(THREE.DynamicDrawUsage);
  function attribute(name: string, size: number, offset: number) {
    const value = new THREE.InterleavedBufferAttribute(data, size, offset);
    geometry.setAttribute(name, value);
    return value;
  }
  const marks = attribute("fishMark", 2, 0);
  const opacity = attribute("fishOpacity", 1, 2);
  const form = attribute("fishForm", 1, 3);
  const swimStyle = attribute("fishSwim", 1, 4);
  const material = new THREE.ShaderMaterial({
    vertexShader: shadowVertex,
    fragmentShader: shadowFragment,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 0 },
      uStream: { value: 0 },
      uInk: { value: new THREE.Color("#09283a") },
    },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return { geometry, material, data, marks, opacity, form, swimStyle, transform: new THREE.Matrix4() };
}
