import { BufferGeometry, CylinderGeometry, Float32BufferAttribute } from "three";

// Bow the trunk between its two attachment points. The base flares into
// the roots and the shallow grooves turn with the grain as the wood tapers.
export function limb() {
  const geometry = new CylinderGeometry(.55, 1, 1, 12, 4);
  const p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5, x = p.getX(i), z = p.getZ(i);
    const grain = 1 + .07 * Math.sin(5 * Math.atan2(z, x) + t * 2) + .2 * (1 - t) ** 5;
    const bow = 4 * t * (1 - t);
    p.setXYZ(i, x * grain + .43 * bow, p.getY(i), z * grain + .25 * bow * (1 - 2 * t));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// A single curved strip per blade. Reuse the same shape on the paving,
// with a gentler curl so neither edge cuts into the stone.
export function leafSpray(form: "canopy" | "distant" | "fallen" = "canopy") {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const fallen = form === "fallen";
  const count = fallen ? 1 : 18;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, c = Math.cos(a), s = Math.sin(a);
    const r = fallen ? -.5 : Math.sqrt(i / count) * .51;
    const h = fallen ? 0 : .26 - r * r * 1.2 + .085 * Math.sin(i * 11);
    const length = fallen ? 1 : .274 + .067 * Math.cos(i * 4);
    const width = length * (.31 + .044 * Math.sin(i * 5));
    const tilt = fallen ? .02 : .12 * Math.sin(i * 3.7) - r * .29;
    const shade = fallen ? 1 : .93 + .23 * Math.sin(i * 7) + h * .5;
    const arch = fallen ? .085 : .044 + .027 * Math.sin(i * 2.3);
    const base = positions.length / 3;
    function vertex(t: number, side: number, value: number) {
      const d = r + length * t, bend = 4 * t * (1 - t);
      const across = width * (side + .19 * bend * Math.cos(i * 7));
      positions.push(c * d - s * across, h + tilt * t + arch * bend * (1 - .38 * Math.abs(side)), s * d + c * across);
      const light = shade * value;
      colors.push(light, light * (.91 + t * .12), light * .92);
    }
    if (form === "distant") {
      // Keep leaf tips in place as the canopy recedes to a few pixels.
      vertex(0, 0, .54);
      vertex(.44, 1, .94);
      vertex(1, 0, 1.29);
      vertex(.49, -.92, .89);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      continue;
    }
    vertex(0, 0, .54);
    vertex(.23, .79, .75);
    vertex(.44, 1, .94);
    vertex(.71, .72, 1.12);
    vertex(1, 0, 1.29);
    vertex(.73, -.63, 1.04);
    vertex(.49, -.92, .89);
    vertex(.22, -.74, .71);
    indices.push(base, base + 1, base + 7, base + 3, base + 4, base + 5);
    for (let j = 1; j <= 2; j++) {
      const left = base + j, right = base + 8 - j;
      indices.push(left, left + 1, right, right, left + 1, right - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
