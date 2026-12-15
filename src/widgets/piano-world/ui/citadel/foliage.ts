import { BufferGeometry, Float32BufferAttribute } from "three";

// Each spray is a single instanced geometry. Fold the two faces of a leaf
// around its midrib so the lit and shaded halves survive at close range.
export function leafSpray() {
  const positions: number[] = [],
    colors: number[] = [];
  const geometry = new BufferGeometry();
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4,
      c = Math.cos(a),
      s = Math.sin(a);
    const r = Math.sqrt(i / 28) * 0.52;
    const h = 0.26 - r * r * 1.2 + 0.085 * Math.sin(i * 11);
    const length = 0.24 + 0.06 * Math.cos(i * 4);
    const width = 0.46 * length;
    const tilt = 0.14 * Math.sin(i * 3.7) - r * 0.24;
    const shade = 0.93 + 0.27 * Math.sin(i * 7) + h * 0.5;
    const vertex = (along: number, across: number, fold: number, value: number) => {
      const d = r + length * along;
      positions.push(c * d - s * across, h + tilt * along + fold, s * d + c * across);
      const light = shade * value;
      colors.push(light, light * (0.91 + along * 0.12), light * 0.92);
    };
    for (const side of [-1, 1]) {
      vertex(0, 0, 0, 0.55);
      vertex(0.5, width * side, -0.045, 1);
      vertex(1, 0, 0, 1.4);
    }
  }
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
