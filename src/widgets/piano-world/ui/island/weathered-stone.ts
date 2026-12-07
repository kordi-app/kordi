import { BufferGeometry, Float32BufferAttribute } from "three";

/** A broad buried foot, chipped shoulders, and tilted strata instead of a regular polyhedron. */
export function weatheredStone(seed: number, wet = false) {
  const sides = 9;
  const rows = [
    { y: -0.60, r: 0.69, shade: 0.59 },
    { y: -0.25, r: 0.94, shade: wet ? 0.65 : 0.80 },
    { y: 0.13, r: 1.0, shade: wet ? 0.74 : 0.94 },
    { y: 0.54, r: 0.81, shade: wet ? 0.99 : 1.03 },
    { y: 0.77, r: 0.43, shade: 1.06 },
  ];
  const points: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const spice = wet ? 0.06 : 0;
  for (const [row, band] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2 + 0.10 * Math.sin(i * 5.2 + seed);
      const radius = band.r * (1 + 0.15 * Math.sin(i * 2.7 + seed) + 0.08 * Math.cos(row * 1.9 + i));
      const c = Math.cos(a), s = Math.sin(a);
      points.push(c * radius + row * 0.044, band.y + c * 0.13 + s * 0.09 + 0.10 * Math.sin(i * 2.2 + row), s * radius * 0.83);
      const shade = band.shade * (0.93 + 0.085 * Math.sin(i * 1.9 + row * 2.3 + seed));
      colors.push(shade * (1 - spice), shade, shade * (0.94 + spice));
      if (row === 0) continue;
      const k = row * sides + i, next = row * sides + (i + 1) % sides;
      faces.push(k - sides, k, next, k - sides, next, next - sides);
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const top = (rows.length - 1) * sides;
    faces.push(0, i, i + 1, top, top + i + 1, top + i);
  }
  const indexed = new BufferGeometry();
  indexed.setAttribute("position", new Float32BufferAttribute(points, 3));
  indexed.setAttribute("color", new Float32BufferAttribute(colors, 3));
  indexed.setIndex(faces);
  const stone = indexed.toNonIndexed();
  indexed.dispose();
  stone.computeVertexNormals();
  return stone;
}
