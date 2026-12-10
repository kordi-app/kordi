import { BufferGeometry, Color, Float32BufferAttribute, type ColorRepresentation } from "three";
import { FishSculpt } from "./sculpt";

export type WingSection = readonly [span: number, front: number, rear: number, y: number, thickness: number];

export function wingTop(sections: WingSection[], span: number, x: number) {
  let i = 0;
  while (i < sections.length - 2 && sections[i + 1][0] < span) i++;
  const a = sections[i],
    b = sections[i + 1],
    t = (span - a[0]) / (b[0] - a[0]);
  const front = a[1] + t * (b[1] - a[1]),
    rear = a[2] + t * (b[2] - a[2]);
  const chord = Math.min(1, Math.max(0, (x - rear) / (front - rear)));
  const up = Math.sqrt(Math.max(0, 1 - (2 * chord - 1) ** 2));
  return (
    a[3] +
    t * (b[3] - a[3]) +
    (a[4] + t * (b[4] - a[4])) * (up * (0.56 + 0.72 * chord) + 0.34 * Math.sin(Math.PI * chord))
  );
}

/** Closed airfoil sections give each wing a rounded leading edge and a thin trailing edge. */
export function rayWing(
  s: FishSculpt,
  side: number,
  sections: WingSection[],
  pigment: (x: number, span: number, up: number, chord: number) => ColorRepresentation,
) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const color = new Color(),
    count = 64;
  let rows = 0;
  for (let j = 1; j < sections.length; j++) {
    const a = sections[j - 1],
      b = sections[j];
    for (let step = 0; step < (j === sections.length - 1 ? 5 : 4); step++, rows++) {
      const t = step / 4;
      const [z, front, rear, y, thick] = a.map((value, i) => value + (b[i] - value) * t);
      for (let k = 0; k < count; k++) {
        const angle = (Math.PI * 2 * k) / count,
          u = (1 + Math.cos(angle)) / 2,
          up = Math.sin(angle);
        const x = rear + (front - rear) * u;
        positions.push(x, y + thick * (up * (0.56 + 0.72 * u) + 0.34 * Math.sin(Math.PI * u)), side * z);
        color.set(pigment(x, z, up, u));
        colors.push(color.r, color.g, color.b);
        if (rows > 0) {
          const p = (rows - 1) * count + k,
            q = (rows - 1) * count + ((k + 1) % count);
          if (side > 0) indices.push(p, q, p + count, q, q + count, p + count);
          else indices.push(p, p + count, q, q, p + count, q + count);
        }
      }
    }
  }
  const last = (rows - 1) * count;
  for (let i = 1; i < count - 1; i++) {
    if (sections[0][0] > 0) {
      if (side > 0) indices.push(0, i + 1, i);
      else indices.push(0, i, i + 1);
    }
    if (side > 0) indices.push(last, last + i, last + i + 1);
    else indices.push(last, last + i + 1, last + i);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  s.add(g);
}
