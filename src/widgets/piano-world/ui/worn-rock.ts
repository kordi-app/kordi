import { BufferGeometry, Float32BufferAttribute } from "three";

// Continuous angular harmonics carry the same ridges through each layer.
// Keep the waterline close to a unit ellipse for the shoreline distance field.
export function wornRock(seed: number, sides = 12, ledges = false) {
  const profile = ledges
    ? [[-.92, .91], [-.22, 1.02], [.08, .96], [.22, .78], [.34, .82],
       [.49, .72], [.55, .60], [.74, .61], [.91, .43], [.98, .25]]
    : sides < 8 ? [[-.66, .72], [0, 1], [.73, .69]]
    : [[-.88, .48], [-.55, .87], [-.08, 1], [.37, .94], [.77, .71], [.95, .38]];
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  const lean = .19 * Math.sin(seed * 4.3);
  for (const [row, [y, radius]] of profile.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides;
      const c = Math.cos(a), s = Math.sin(a);
      const fold = .1 * Math.cos(3 * a + seed) + .067 * Math.sin(5 * a - seed + y) +
        .044 * Math.cos(7 * a + seed * 3 + 2 * y);
      const r = radius * (1 + fold + .035 * Math.sin(3 * a + y * 9));
      const tilt = .13 * c + .08 * s * Math.cos(seed) + .067 * Math.cos(3 * a + seed * 2);
      positions.push(c * r + lean * y, y + tilt * radius, s * r + .11 * y);
      uv.push(c * radius * .5 + .5, s * radius * .5 + .5);
      if (row === 0) continue;
      const k = row * sides + i, next = row * sides + (i + 1) % sides;
      indices.push(k - sides, k, next, k - sides, next, next - sides);
    }
  }
  const top = (profile.length - 1) * sides;
  const end = positions.length / 3;
  positions.push(-lean, -1, -.11, lean, 1, .11);
  uv.push(.5, .5, .5, .5);
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    indices.push(end, i, next, end + 1, top + next, top + i);
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(positions, 3));
  shape.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}
