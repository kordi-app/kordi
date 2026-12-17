import * as THREE from "three";
import { SHADOW_CACHE_RADIUS, SHADOW_SPACING, SWIM_STYLE } from "../../fishing-water";
import { SEA_GRID_HEIGHT_GLSL, SEA_SURFACE_GLSL } from "../island/sea-surface";

// fishMark.x holds normal, gold and pearl (0..2), then their striped variants.
export const BELL_MARK = 3;

// Elongated silhouettes bend in geometry space. Moving their UVs as well
// would let the water stretch a fish as it crosses a ripple.
const flexible = /* glsl */ `
  bool flexibleBody(float form) {
    return (form >= 0.0 && form < 1.5) || (form > 5.5 && form < 9.5);
  }
`;

const shadowVertex = /* glsl */ `
  uniform float uTime;
  uniform float uStream;
  attribute vec2 fishMark;
  attribute float fishOpacity;
  attribute float fishForm;
  attribute float fishSwim;
  attribute float fishPhase;
  attribute float fishTile;
  attribute vec3 fishBank;
  uniform float uMotion;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vMark;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying float vTile;
  varying float vContact;
  varying vec2 vWaterXZ;
  ${SEA_SURFACE_GLSL}
  ${SEA_GRID_HEIGHT_GLSL}
  ${flexible}
  // Integrate tangent angles along the spine. Equal steps stay equal in
  // length during the stroke, and the tail follows the earlier turn.
  vec2 tangentAt(float z, float beat, float power, float eel) {
    float tail = smoothstep(-.19, .48, -z);
    float trail = mix(fishBank.x, fishBank.y, smoothstep(.0, .38, -z));
    // The nose leads, the trunk bows and the tail keeps its earlier tangent.
    float turn = trail * clamp(z, -.48, .23) * mix(2.55,2.85,eel);
    float wave = sin(beat + z * mix(6.0,8.4,eel));
    float angle = turn + wave * power * mix(.045 + .39*tail, .135 + .40*tail, eel);
    angle *= 1.0 - fishBank.z * smoothstep(-.22, .0, z);
    return vec2(sin(angle),cos(angle));
  }
  vec2 swimSpine(vec2 p) {
    float eel = float(fishForm == 7.0);
    float tempo = 1.0 + .13 * sin(fishPhase * 3.31);
    float cycle = uTime * tempo;
    float drive = .5 + .5 * sin(cycle*1.63 + fishPhase + .55*sin(cycle*.81));
    float power = mix(.31,1.0,smoothstep(.05,.90,drive));
    power = min(1.12,power + abs(fishBank.x)*.28);
    float rate = fishSwim == 1.0 ? 8.8 : (fishSwim == 2.0 ? 3.0 : 5.6);
    float beat = fishPhase + cycle*mix(rate,3.65,eel) + .68*drive;
    float segment = p.y * .25;
    vec2 centre = vec2(0.);
    for (int i=0; i<4; i++) {
      centre += segment * tangentAt((float(i)+.5)*segment, beat, power, eel);
    }
    vec2 dir = tangentAt(p.y,beat,power,eel);
    return centre + p.x * mix(vec2(1.,0.),vec2(dir.y,-dir.x),.76);
  }
  void main() {
    vUv = uv;
    vFishOpacity = fishOpacity;
    vMark = fishMark;
    vForm = fishForm;
    vTile = fishTile;
    vContact = fishBank.z;
    vSwim = fishSwim;
    vSwimPhase = fishPhase;
    vec3 spine = position;
    if (flexibleBody(fishForm) && uMotion > .5) {
      spine.xz = swimSpine(position.xz);
    } else {
      float arc = position.z * fishBank.x * uMotion * (1.0 - fishBank.z);
      spine.x += .5 * arc * position.z;
      spine.z *= 1.0 - arc * arc / 6.0;
    }
    vec4 instancePosition = instanceMatrix * vec4(spine, 1.0);
    vec4 world = modelMatrix * instancePosition;
    vWaterXZ = world.xz;
    // Follow the ocean grid itself so the sea can't intermittently cover the decal.
    if (uStream < 0.5) world.y += seaMeshHeight(world.xz, uTime);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const shadowFragment = /* glsl */ `
  ${flexible}
  uniform float uTime;
  uniform float uMotion;
  uniform float uStream;
  uniform vec3 uInk;
  uniform sampler2D uRelief;
  uniform bool uReady;
  varying vec2 vUv;
  varying float vFishOpacity;
  varying vec2 vMark;
  varying float vForm;
  varying float vSwim;
  varying float vSwimPhase;
  varying float vTile;
  varying float vContact;
  varying vec2 vWaterXZ;

  // Two bars across the back, dark against gold and pearl, light on ordinary fish.
  vec3 pondMark(vec3 ink, float along, float tint) {
    if (vMark.x < ${BELL_MARK - .5}) return ink;
    float distanceToBar = abs(abs(along - .07) - .095);
    float stripe = 1.0 - smoothstep(.021, .045, distanceToBar);
    return mix(ink, tint > .5 ? uInk : vec3(.99, .89, .61), stripe);
  }

  void main() {
    float tint = vMark.x > ${BELL_MARK - .5} ? vMark.x - ${BELL_MARK}.0 : vMark.x;
    vec2 p = (vUv - 0.5) * vec2(0.62, 1.12);
    float phase = dot(vWaterXZ, vec2(2.4, 4.1));
    float ripple = sin(phase - uTime * 2.1) * uMotion;
    float tempo = 1.0 + .17 * sin(vSwimPhase * 3.31);
    float cycle = uTime * tempo;
    float stroke = .5 + .5 * sin(cycle * 2.22 + vSwimPhase + .63 * sin(cycle * .95));
    if (!flexibleBody(vForm)) {
      float tail = smoothstep(-.09,.43,-p.y);
      float effort = smoothstep(.12,.85,stroke);
      float beat = vSwimPhase + cycle * 5.6;
      float amplitude = .044;
      p.x += ripple * .012;
      if (vSwim == ${SWIM_STYLE.dart}.0) {
        beat = vSwimPhase + cycle * 10.5;
        amplitude = mix(.022,.074,pow(.5+.5*sin(uTime*2.8+vSwimPhase),2.0));
      } else if (vSwim == ${SWIM_STYLE.hover}.0) {
        beat = vSwimPhase + cycle * 3.8;
        amplitude = .024;
      }
      amplitude *= .32 + .84 * effort;
      beat += stroke * .96;
      p.x += sin(beat+p.y*5.0)*(.014+.008*effort)*uMotion*(1.0-smoothstep(.02,.38,abs(p.y)));
      if (vSwim == ${SWIM_STYLE.ray}.0) {
        float wing = smoothstep(.04,.29,abs(p.x));
        float flap = sin(vSwimPhase+cycle*3.5-abs(p.x)*8.0);
        p.y += flap*wing*.052*uMotion;
        p.x *= 1.0+(.5+.5*flap)*wing*.15*uMotion;
        p.x += tail*sin(beat+p.y*5.0)*.027*uMotion;
      } else {
        p.x += tail*sin(beat+p.y*6.0)*amplitude*uMotion;
      }
    }

    bool horse = vForm > 3.5 && vForm < 4.5;
    if (horse) {
      p.y += .032 * sin(cycle * 2.25 + vSwimPhase) * uMotion;
      p.x += p.y * .14 * sin(cycle * 1.84 + vSwimPhase) * uMotion;
    }
    p = mix(p, (vUv - 0.5) * vec2(.62,1.12), vContact * smoothstep(-.18,.12,p.y));
    // Red is coverage, green is the height of the back, blue the distance
    // through the fish. Thin fins transmit more water light than the trunk.
    if (uReady && vTile >= 0.0) {
      float index = floor(vTile + .5);
      vec2 tile = vec2(mod(index,9.0),8.0-floor(index/9.0));
      vec2 local = clamp(p / vec2(.62,1.12) + .5, .015, .985);
      vec2 coord = (tile + local) / 9.0;
      vec3 relief = texture2D(uRelief, coord).rgb;
      float wet = .5 + .5*sin(vSwimPhase + cycle*1.1)*uMotion;
      float depth = .18 + .35*wet + .16*(1.0-stroke);
      float coverage = smoothstep(.06,.89,relief.r);
      float thickness = clamp(relief.b,0.0,1.0);
      float back = relief.g;
      // A raking highlight follows the ridge and breaks up with the waves.
      float slope = texture2D(uRelief,coord-vec2(.004,0.0)).g
                  - texture2D(uRelief,coord+vec2(.004,0.0)).g;
      float sheen = max(0.0,.56*back + .6*slope + .16*ripple);
      vec3 ink = tint > 1.5 ? vec3(.68,.85,.96) : tint > .5 ? vec3(.90,.46,.075) : uInk;
      vec3 glint = tint > .5 ? vec3(.18,.14,.08) : vec3(.022,.092,.106);
      vec3 color = ink * (.45 + .35*depth) + glint * sheen*sheen;
      float opacity = coverage*(.42+.39*sqrt(thickness))*(1.0-.38*depth);
      float cover = smoothstep(vMark.y-.08,vMark.y+.08,p.y);
      gl_FragColor = vec4(pondMark(color, p.y, tint),opacity*cover*vFishOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    // Procedural fallback while the shared map loads or if offline.
    vec2 bodySize = vec2(0.147, 0.263);
    bool slender = vForm > .5 && vForm < 1.5;
    // Keep narrow schools readable against the bright, oblique creek surface.
    if (slender) bodySize = vec2(.092, .318);
    if (vForm > 1.5 && vForm < 2.5) bodySize = vec2(0.098, 0.31);
    if (vForm > 2.5 && vForm < 3.5) bodySize = vec2(0.17, 0.21);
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
    if (slender) {
      float spread = .146 + .023 * sin(vSwimPhase + cycle * 5.6) * uMotion;
      float fins = abs(p.x) / spread + abs(p.y - .16 + abs(p.x) * .82) / .085;
      edge = min(edge, fins);
    }
    if (vForm > 1.5 && vForm < 2.5) {
      float ridge = max(abs(p.x - 0.103) / 0.052 + (p.y - 0.055) * 2.6, abs(p.y - 0.055) / 0.138);
      edge = min(edge, ridge);
    }
    if (vForm > 2.5 && vForm < 3.5) {
      float wing = abs(p.x) / 0.27 + abs(p.y - 0.065 + abs(p.x) * 0.28) / 0.20;
      edge = min(edge, wing);
    }
    if (horse) {
      // Profile view: arched neck, coronet, tubular snout and an open spiral.
      float head = length((p - vec2(.012,.273)) / vec2(.108,.092));
      float snout = length((p - vec2(.139,.243)) / vec2(.106,.035));
      float lip = length((p - vec2(.226,.243)) / vec2(.024,.046));
      float crown = abs(p.x + .060 + .38*(p.y-.34))/.055 + abs(p.y-.342)/.093;
      float neck = length((p - vec2(-.068,.164)) / vec2(.073,.145));
      float belly = length((p - vec2(-.008,.005)) / vec2(.119,.167));
      float sail = abs(p.x+.13)/.064 + abs(p.y-.055)/.11;
      float stem = length((p - vec2(-.068,-.158)) / vec2(.05,.132));
      vec2 q = p - vec2(.020,-.259);
      float angle = mod(atan(q.y, q.x) + 3.57, 6.283185);
      float coil = abs(length(q) - (.11 - .010 * angle)) / (.038 - .003 * angle);
      if (angle > 5.57) coil = 2.0;
      float curl = length((p - vec2(-.002,-.210)) / vec2(.026,.025));
      edge = min(min(min(head, snout), min(lip, crown)), min(neck, min(belly, sail)));
      edge = min(edge, min(stem, min(coil, curl)));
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
      edge = length(vec2(p.x / 0.043, (p.y - 0.025) / 0.437));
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
    float silhouette = 1.0 - smoothstep(horse ? .78 : .64, 1.20, edge);
    float opacity = mix(0.46, 0.49, uStream) * (0.93 + 0.07 * ripple);
    vec3 ink = tint > 1.5 ? vec3(.68,.85,.96) : tint > .5 ? vec3(.98,.53,.08) : uInk;
    float cover = smoothstep(vMark.y - .08, vMark.y + .08, p.y);
    gl_FragColor = vec4(pondMark(ink, p.y, tint), silhouette * opacity * vFishOpacity * cover);
    if (vForm < -.5) {
      float grains = .67 + .33*sin(95.0*p.x + phase)*cos(79.0*p.y);
      gl_FragColor = vec4(.82,.64,.35, (1.0-smoothstep(.02,.3,length(p)))*grains*vFishOpacity);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// One leader and up to four followers per cached cell, plus lure and five sand puffs.
// Only the populated prefix is drawn.
const cellsAcross = Math.ceil(2 * SHADOW_CACHE_RADIUS / SHADOW_SPACING) + 1;
export const SHADOW_CAP = cellsAcross ** 2 * 5 + 6;

export function createShadowLayer() {
  // Small triangles keep each silhouette close to the waves. The shader
  // attributes share one dynamic upload, independent of the instance transforms.
  const geometry = new THREE.PlaneGeometry(.62, 1.12, 4, 16).rotateX(Math.PI / 2);
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(SHADOW_CAP * 10), 10)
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
  const phase = attribute("fishPhase", 1, 5);
  const tile = attribute("fishTile", 1, 6);
  const bank = attribute("fishBank", 3, 7);
  const material = new THREE.ShaderMaterial({
    vertexShader: shadowVertex,
    fragmentShader: shadowFragment,
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 0 },
      uStream: { value: 0 },
      uRelief: { value: null },
      uReady: { value: false },
      uInk: { value: new THREE.Color("#09283a") },
    },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return { geometry, material, data, marks, opacity, form, swimStyle, phase, tile, bank, transform: new THREE.Matrix4() };
}

/** The head-to-tail axis follows screen up, independent of the direction of travel. */
export function uprightSeahorse(matrix: THREE.Matrix4, camera: THREE.Camera,
  x: number, y: number, z: number, size: number, heading: number) {
  const view = camera.matrixWorldInverse.elements;
  const rightX = view[0], rightZ = view[8];
  const distance = Math.max(.1, -(view[2]*x + view[6]*y + view[10]*z + view[14]));
  // Correct the perspective shear at the edges of the screen and the
  // foreshortening of a vertical silhouette on a shallow water plane.
  const shear = (view[0]*x + view[4]*y + view[8]*z + view[12]) / distance * Math.hypot(view[2],view[10]);
  const height = size * THREE.MathUtils.clamp(.88*distance/Math.max(.1,camera.matrixWorld.elements[13]-y),1,1.85);
  const side = Math.sin(heading) * rightX + Math.cos(heading) * rightZ;
  const width = (side < 0 ? -1 : 1) * (.66 + .34 * Math.abs(side)) * size;
  matrix.set(rightX * width, 0, (rightZ + rightX*shear)*height, x, 0, size, 0, y,
    rightZ * width, 0, (-rightX + rightZ*shear)*height, z, 0, 0, 0, 1);
}
