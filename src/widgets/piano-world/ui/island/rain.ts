import { hash } from "../../engine/island";

const HEIGHT = 12;
const wrap = (value: number, span: number) => value - span * Math.floor(value / span + .5);

export function createRain(count: number) {
  const drops = Array.from({ length: count }, (_, i) => {
    const size = hash(i, 41);
    return {
      phase: hash(i, 42) * HEIGHT,
      speed: 7.5 + 5.5 * size + hash(i, 43),
      exposure: .014 + .017 * hash(i, 44),
      opacity: .3 + .52 * size,
      drift: .78 + .44 * hash(i, 45),
      lap: NaN, x: 0, z: 0, brightness: 0,
    };
  });

  // Write into the same two GPU buffers throughout the shower. The player
  // moves the bounds of the effect, not the drops inside them.
  return function updateRain(time: number, center: { x: number; y: number; z: number },
    vertices: Float32Array, colors: Float32Array) {
    const gust = Math.sin(time * .83) * .65 + Math.sin(time * 1.71) * .22;
    const crosswind = Math.sin(time * .57) * .48;
    const strength = .86 + .1 * Math.sin(time * .53) + .04 * Math.sin(time * 1.38);
    // Integrate the wind analytically, so the streak and its motion agree
    // even at low frame rates.
    const windX = 1.35 * time - .65 / .83 * Math.cos(time * .83) - .22 / 1.71 * Math.cos(time * 1.71);
    const windZ = -.48 / .57 * Math.cos(time * .57);
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      const fall = d.phase + time * d.speed + center.y;
      const lap = Math.floor(fall / HEIGHT);
      if (lap !== d.lap) {
        d.lap = lap;
        const seed = lap * count + i;
        d.x = hash(seed, 46) * 26;
        d.z = hash(seed, 47) * 24;
        d.brightness = .66 + hash(seed, 48) * .34;
      }
      const x = wrap(d.x + windX * d.drift - center.x, 26);
      const z = wrap(d.z + windZ * d.drift - center.z, 24);
      const y = 10 - (fall - lap * HEIGHT);
      const k = i * 6;
      vertices[k] = x;
      vertices[k + 1] = y;
      vertices[k + 2] = z;
      vertices[k + 3] = x + (1.35 + gust) * d.drift * d.exposure;
      vertices[k + 4] = y - d.speed * d.exposure;
      vertices[k + 5] = z + crosswind * d.drift * d.exposure;
      const fade = Math.min(1, (13 - Math.abs(x)) / 2, (12 - Math.abs(z)) / 2, 10 - y, y + 2);
      const alpha = fade * strength * d.opacity * d.brightness;
      colors[i * 8 + 3] = alpha * .38;
      colors[i * 8 + 7] = alpha;
    }
  };
}
