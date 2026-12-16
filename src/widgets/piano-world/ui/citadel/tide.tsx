import { useFrame } from "@react-three/fiber";
import { MeshStandardMaterial, PlaneGeometry, type Texture } from "three";
import { useBuilt } from "../island/shared";
import { quality } from "../quality";
import { seaLevel, shoreline, shoreSpan } from "./shore";
import { softenShadows } from "./visibility";

// Most vertices belong to the harbour. Just one skirt outside the reef
// reaches beyond the fog, even looking diagonally out from the lighthouse.
export function seaSurface(steps: number) {
  const plane = new PlaneGeometry(shoreSpan, shoreSpan, steps, steps).rotateX(-Math.PI / 2);
  const p = plane.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) >= shoreSpan / 2) p.setX(i, p.getX(i) * 3);
    if (Math.abs(p.getZ(i)) >= shoreSpan / 2) p.setZ(i, p.getZ(i) * 3);
  }
  return plane;
}

const swell = /* glsl */ `
  vSea = position.xz;
  float wave = sin(dot(vSea, vec2(.33,.49)) + uTime * 1.31);
  float crossSea = sin(dot(vSea, vec2(-.57,.28)) + uTime * 1.07);
  transformed.y += .069 * wave + .041 * crossSea;
`;

const water = /* glsl */ `
  vec2 flow = vec2(.026, .011) * uTime;
  vec3 swash = texture2D(uWaterNoise, vSea * .026 - flow * .37).rgb;
  vec3 ripple = texture2D(uWaterNoise, vSea * vec2(.049,.135) + flow + swash.gb * .035).rgb;
  vec3 chop = texture2D(uWaterNoise, vSea.yx * vec2(.079,.037) - flow.yx + ripple.rg * .028).rgb;
  vec2 detailUV = vec2(vSea.x + vSea.y * .24, vSea.y - vSea.x * .24);
  vec3 ripples = texture2D(uWaterNoise, detailUV * vec2(.128,.48) + flow.yx * 1.6 + ripple.rg * .073).rgb;
  vec2 edge = texture2D(uShore, vSea / uSpan + .5).rg;
  vec2 slope = (ripple.rg + chop.gr - 1.) * vec2(.33,.28) + (swash.rg - .5) * .28;
  slope += (ripples.rg - .5) * vec2(.18,.24);
  vec3 up = normalize(vec3(slope.x, 1., slope.y));
  vec3 eye = normalize(cameraPosition - vec3(vSea.x, ${seaLevel}, vSea.y));
  float fresnel = pow(1. - clamp(dot(eye, up), 0., 1.), 3.);
  float light = .64 * swash.r + .36 * chop.r;
  vec3 deep = mix(vec3(.011,.041,.065), vec3(.024,.179,.186), light);
  vec3 shallows = mix(vec3(.022,.213,.221), vec3(.13,.46,.37), swash.g);
  vec3 colour = mix(deep, shallows, edge.r * .92);
  colour *= 1. - .5 * edge.g;
  colour = mix(colour, vec3(.32,.48,.52), fresnel * .69);
  // Thin, broken lace against the lee of each rock and a second retreating wash.
  float strand = edge.r + .17 * (swash.r - .5) + .135 * (ripple.g - .5);
  float breaker = .77 + .074 * sin(uTime * 1.62 + swash.r * 5.4);
  float foam = smoothstep(breaker, breaker + .16, strand) * (.42 + ripple.b * .72);
  foam += (1. - smoothstep(.014,.077,abs(strand - breaker + .16))) *
    smoothstep(.48,.71,chop.g) * .6;
  foam *= .7 + .58 * ripples.g;
  float flecks = smoothstep(.735,.85, ripples.r * .49 + ripple.r * .31 + chop.g * .20);
  foam += flecks * (.44 + edge.r * .5);
  colour *= .91 + .18 * ripples.r;
  diffuseColor.rgb = mix(colour, vec3(.79,.94,.87), clamp(foam,0.,1.));
`;

function tide(patina: Texture) {
  const high = quality.tier === "high";
  const mask = shoreline(high ? 768 : 384);
  const geometry = seaSurface(high ? 72 : 40);
  const timer = { value: 0 };
  const material = new MeshStandardMaterial({ roughness: .32 });
  material.customProgramCacheKey = () => "harbour-tide";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: timer, uSpan: { value: shoreSpan }, uShore: { value: mask }, uWaterNoise: { value: patina },
    });
    const common = "varying vec2 vSea; uniform float uTime;\n";
    shader.vertexShader = common + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + swell);
    shader.fragmentShader = common + "uniform float uSpan; uniform sampler2D uShore, uWaterNoise;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", water)
        .replace("#include <normal_fragment_maps>", "normal = normalize(mat3(viewMatrix) * up);");
  };
  return {
    geometry, material: softenShadows(material),
    update(time: number) { timer.value = time; },
    dispose() { geometry.dispose(); material.dispose(); mask.dispose(); },
  };
}

export function Tide({ texture }: { texture: Texture }) {
  const surface = useBuilt(() => tide(texture));
  useFrame(({ clock }) => surface.update(clock.elapsedTime));
  return <mesh position-y={seaLevel} geometry={surface.geometry} material={surface.material} renderOrder={1} receiveShadow />;
}
