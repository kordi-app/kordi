import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat } from "three";
import { masonry, paving, turrets } from "../../engine/citadel";

export const seaLevel = -.38;
export const shoreSpan = 256;

type Outcrop = { x: number; z: number; rx: number; rz: number; height: number; yaw: number };

function coast() {
  let seed = 0x741;
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const reefs: Outcrop[] = [];
  // Stacks in uneven groups, with open channels looking out to sea.
  for (let i = 0; i < 24; i++) {
    const a = (i + roll() * .6) * Math.PI / 12;
    const range = 87 + roll() * 22;
    const size = 5.4 + roll() * 6.7;
    const height = size * (.6 + 1.7 * roll());
    for (let j = 0; j < 5; j++) {
      const angle = a + (roll() - .5) * .32;
      const d = range + (j ? roll() * 24 - 12 : 0);
      const r = size * (j ? .27 + roll() * .52 : 1);
      reefs.push({
        x: Math.cos(angle) * d, z: Math.sin(angle) * d,
        rx: r, rz: r * (.54 + .45 * roll()), height: j ? height * (.06 + .5 * roll()) : height,
        yaw: roll() * 6.28,
      });
    }
  }
  // Low skerries below the western wall, lighthouse and tidal stair.
  for (const [x, z, size] of [[-79, -2, 4.6], [-56, 48, 4], [-20, 63, 3.7], [17, 54, 3.8],
    [33, 45, 3.1], [49, 29, 4], [65, 9, 4.5], [64, -36, 4], [44, -64, 5], [-18, -64, 3.5]]) {
    for (let i = 0; i < 6; i++) {
      const r = size * (i ? .16 + .48 * roll() : 1);
      reefs.push({ x: x + (roll() - .5) * size * 2, z: z + (roll() - .5) * size * 2,
        rx: r, rz: r * .78, height: r * (.24 + roll() * .67), yaw: roll() * 6.28 });
    }
  }
  return reefs;
}
export const reefs = coast();

// Bake contact and shallow-water falloff once. Only visit the padded
// footprints of objects that actually meet the water, in world X/Z.
export function shoreline(size: number) {
  const data = new Uint8Array(size * size * 2);
  const step = shoreSpan / size;
  function footprint(x: number, z: number, rx: number, rz: number, ellipse = false, yaw = 0) {
    const pad = Math.max(rx, rz) + 5;
    const pixel = (d: number) => Math.max(0, Math.min(size, Math.floor(size / 2 + d / step)));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const left = pixel(x - pad), right = pixel(x + pad);
    const bottom = pixel(z - pad), top = pixel(z + pad);
    for (let j = bottom; j < top; j++) {
      const dz = (j + .5 - size / 2) * step - z;
      for (let i = left; i < right; i++) {
        const dx = (i + .5 - size / 2) * step - x;
        const u = Math.abs(c * dx - s * dz), v = Math.abs(s * dx + c * dz);
        const dist = ellipse
          ? (Math.sqrt((u / rx) ** 2 + (v / rz) ** 2) - 1) * Math.min(rx, rz)
          : Math.sqrt(Math.max(0, u - rx) ** 2 + Math.max(0, v - rz) ** 2);
        if (dist >= 5) continue;
        const offset = 2 * (j * size + i);
        data[offset] = Math.max(data[offset], 255 * (1 - Math.max(dist, 0) / 5));
        if (!ellipse) data[offset + 1] = Math.max(data[offset + 1], 255 * (1 - dist / 5));
      }
    }
  }
  for (const { x, z, w, d, top, h } of [...paving, ...masonry]) {
    if (top >= seaLevel && top - h <= seaLevel) footprint(x, z, w / 2, d / 2);
  }
  for (const { x, z, r, base } of turrets) if (base <= seaLevel) footprint(x, z, r, r, true);
  for (const { x, z, rx, rz, yaw } of reefs) footprint(x, z, rx, rz, true, yaw);
  const texture = new DataTexture(data, size, size, RGFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
