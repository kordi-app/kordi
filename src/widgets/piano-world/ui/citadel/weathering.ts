import * as THREE from "three";

// One tile of seamless value noise shared by the whole keep. Bake once on entry
// and let mipmaps filter the fine flecks as the camera pulls away.
export function weatheringMap() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let seed = 1842;
  const samples = new Uint8Array(size * size);
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    samples[i] = seed >>> 24;
  }

  const smooth = (t: number) => t * t * (3 - 2 * t);
  function noise(x: number, y: number, period: number) {
    const n = size / period;
    const i = Math.floor(x / period);
    const j = Math.floor(y / period);
    const a = smooth((x % period) / period);
    const b = smooth((y % period) / period);
    const u = (i + 1) % n;
    const v = (j + 1) % n;
    const lo = samples[j * size + i] * (1 - a) + samples[j * size + u] * a;
    const hi = samples[v * size + i] * (1 - a) + samples[v * size + u] * a;
    return lo * (1 - b) + hi * b;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      data[4 * i] = 0.62 * noise(x, y, 32) + 0.38 * noise(x, y, 16);
      data[4 * i + 1] = 0.55 * noise(x, y, 8) + 0.45 * noise(x, y, 4);
      data[4 * i + 2] = 0.4 * noise(x, y, 2) + 0.6 * samples[i];
      data[4 * i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const surface = /* glsl */ `
  vec3 face = abs(normalize(cross(dFdx(vWall), dFdy(vWall))));
  bool flatTop = face.y > .8;
  vec2 p = flatTop ? vWall.xz : vec2(face.x > .75 ? vWall.z : vWall.x, vWall.y);
  vec3 fleck = texture2D(uPatina, p * .105).rgb - .5;
  vec3 stain = texture2D(uPatina, p * (flatTop ? vec2(.029) : vec2(.095, .023))).rgb - .5;
  float grain = dot(fleck, vec3(.36, .44, .4));
  float wash = dot(stain, vec3(.65, .36, .15));
`;

const masonry = /* glsl */ `
  vec2 courses = p / (flatTop ? vec2(1.43, 1.07) : vec2(1.32, .61));
  vec2 pixel = fwidth(courses);
  courses += vec2(fleck.g, fleck.b) * .049;
  courses.x += .5 * mod(floor(courses.y), 2.);
  vec2 cell = floor(courses);
  float block = fract(sin(dot(cell,vec2(12.8,63.9))) * 439.34);
  vec2 f = fract(courses);
  vec2 edge = min(f, 1. - f);
  float border = min(edge.x * 1.6, edge.y);
  float aa = max(.009, max(pixel.x, pixel.y) * .58);
  float joint = smoothstep(.026 - aa, .026 + aa, border);
  float bevel = smoothstep(.85, .98, f.y) - .66 * (1. - smoothstep(.0, .11, f.y));
  float relief = (joint * (.84 + block * .36 + .33 * bevel) + (1. - joint) * .36);
  float detail = 1. - smoothstep(.083, .27, aa);
  // Runoff below cornices and damp at the foot of walls, even without shadow maps.
  float contact = flatTop ? 0. : 1. - smoothstep(0., 1.3, min(vEnds.x, vEnds.y));
  float moss = smoothstep(.15, .47, wash + grain * .6 + contact * .24);
  diffuseColor.rgb *= mix(.92, relief, detail) * clamp(.93 + grain + wash * .77, .36, 1.52);
  diffuseColor.rgb *= mix(vec3(1.), vec3(.78,.81,.46), moss) * (1. - .42 * contact);
`;

// World projection keeps the scale of the stone courses independent of the
// size of each instance. Narrower streaks tie the carpentry and trim to the wall.
export function weathered(map: THREE.Texture, stone: boolean) {
  const mat = new THREE.MeshStandardMaterial({ roughness: stone ? 0.92 : 0.79, flatShading: !stone });
  mat.customProgramCacheKey = () => (stone ? "ashlar" : "trim");
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPatina = { value: map };
    const varyings = "varying vec3 vWall; varying vec2 vEnds;\n";
    shader.vertexShader = varyings + shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
       vWall = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
       vEnds = (.5 + vec2(position.y, -position.y)) * length(instanceMatrix[1].xyz);`,
    );
    shader.fragmentShader = "uniform sampler2D uPatina;\n" + varyings + shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       ${surface}
       ${stone ? masonry : "diffuseColor.rgb *= clamp(.97 + grain * .55 + wash * .52, .52, 1.4);"}`,
    );
  };
  return mat;
}
