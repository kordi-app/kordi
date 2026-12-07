import { BufferGeometry, Float32BufferAttribute } from "three";

/** Small opaque leaf ribbons. One instanced geometry for each plant, no textures or alpha overdraw. */
class Sprigs {
  positions: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  blade(x: number, y: number, z: number, angle: number, rise: number, reach: number, width: number, detail: boolean, tint: number) {
    const start = this.positions.length / 3;
    const rows = detail ? [0, 0.31, 0.64, 0.88] : [0, 0.55, 0.83];
    const sides = detail ? [-1, 0, 1] : [-1, 1];
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const t of rows) {
      const spread = reach * t ** 1.62;
      const height = rise * (t + 0.39 * Math.sin(t * Math.PI));
      const half = width * (0.35 + 0.85 * Math.sin(t * Math.PI)) * (1 - t * 0.49);
      for (const side of sides) {
        this.positions.push(x + c * spread - s * side * half, y + height + (side === 0 ? half * 0.24 : 0), z + s * spread + c * side * half);
        const shade = tint * (0.69 + t * 0.35) * (side === 0 ? 1.05 : side > 0 ? 0.94 : 0.82);
        this.colors.push(shade, shade, shade);
      }
    }
    const tip = this.positions.length / 3;
    this.positions.push(x + c * reach, y + rise, z + s * reach);
    this.colors.push(tint, tint, tint);
    for (let row = 0; row < rows.length; row++) {
      for (let side = 0; side < sides.length - 1; side++) {
        const a = start + row * sides.length + side;
        if (row === rows.length - 1) this.indices.push(a, a + 1, tip);
        else {
          const b = a + sides.length;
          this.indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const GOLDEN_ANGLE = 2.399963229728653;
const wave = (i: number, salt: number) => Math.sin(i * salt + 0.9);

export function grassTuft(detail: boolean) {
  const plant = new Sprigs();
  const blades = detail ? 8 : 6;
  for (let i = 0; i < blades; i++) {
    const a = i * GOLDEN_ANGLE, c = Math.cos(a), s = Math.sin(a);
    const height = (i < 3 ? 0.45 : 0.30) + wave(i, 3.7) * 0.11;
    const bend = (i < 3 ? 0.13 : 0.31) + wave(i, 6.4) * 0.09;
    const base = 0.025 + 0.019 * (i % 3);
    plant.blade(c * base, -0.014, s * base, a + wave(i, 5.9) * 0.24, height, bend,
      0.025 + (i % 3) * 0.008, detail, 0.84 + (i % 4) * 0.054);
  }
  return plant.build();
}

export function shrubSprigs(detail: boolean) {
  const plant = new Sprigs();
  for (let shoot = 0; shoot < (detail ? 11 : 8); shoot++) {
    const angle = shoot * GOLDEN_ANGLE;
    const c = Math.cos(angle), s = Math.sin(angle);
    const height = 0.54 + 0.22 * wave(shoot, 2.1);
    const reach = 0.49 + 0.16 * wave(shoot, 4.1);
    const rootX = c * 0.075, rootZ = s * 0.075;
    plant.blade(rootX, -0.025, rootZ, angle, height, reach, 0.021, false, 0.55);
    for (let pair = 0; pair < (detail ? 3 : 2); pair++) {
      const t = 0.32 + pair * 0.22;
      for (const side of [-1, 1]) {
        const a = angle + side * (0.87 - pair * 0.14);
        plant.blade(rootX + c * reach * t ** 1.62, height * (t + 0.39 * Math.sin(t * Math.PI)), rootZ + s * reach * t ** 1.62,
          a, 0.055 + 0.07 * wave(shoot + pair, 4.9), (0.31 - pair * 0.035) * (0.86 + 0.16 * wave(shoot, 5.1)),
          detail ? 0.077 : 0.1, false, 0.83 + 0.12 * wave(shoot + pair, 6.1));
      }
    }
    plant.blade(rootX + c * reach * 0.83, height * 0.97, rootZ + s * reach * 0.83,
      angle, 0.11, 0.21, 0.068, detail, 1.03);
  }
  return plant.build();
}
