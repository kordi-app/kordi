import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Profile = [radius: number, height: number, finish: string];
const gold = "#daaf62", bronze = "#966533", ivory = "#f1e1b5", jade = "#65988c", slate = "#354e55";

// Turn a cross-section from the centre out. Separate the bands at changes
// of material so that the metal inlay keeps a crisp edge even at low quality.
function turned(segments: number, profile: Profile[]) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const tint = new Color();
  function vertex(angle: number, r: number, h: number, finish: string) {
    positions.push(Math.sin(angle) * r, h, Math.cos(angle) * r);
    tint.set(finish).toArray(colors, colors.length);
    return positions.length / 3 - 1;
  }
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1, finish] = profile[i];
    const start = positions.length / 3;
    for (let j = 0; j < segments; j++) {
      const angle = (j * Math.PI * 2) / segments;
      if (r0) vertex(angle, r0, y0, finish);
      vertex(angle, r1, y1, finish);
    }
    const center = r0 ? -1 : vertex(0, 0, y0, finish);
    for (let j = 0; j < segments; j++) {
      const a = start + (r0 ? 2 : 1) * j, b = j === segments - 1 ? start : a + (r0 ? 2 : 1);
      if (r0) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(center, a, b);
    }
  }
  function finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  return { vertex, indices, finish };
}

export function planter(segments = 48) {
  const stone = "#99978a", recess = "#514e43";
  return turned(segments, [
    [0, 1.02, ""], [1.04, 1.02, "#393528"], [1.07, 1.08, recess], [1.11, 1.11, stone],
    [1.21, 1.11, stone], [1.25, 1.07, "#ada997"], [1.25, .96, stone], [1.19, .89, "#747368"],
    [1.17, .86, recess], [1.18, .82, gold], [1.18, .78, bronze], [1.15, .76, recess],
    [1.08, .31, "#626a6d"], [1.12, .26, recess], [1.17, .2, stone], [1.17, .09, stone],
    [1.13, .01, "#747368"],
  ]).finish();
}

export function compassRose(segments = 96) {
  const { vertex, indices, finish } = turned(segments, [
    [0, .095, ""], [.065, .089, gold], [.081, .072, bronze], [.105, .072, jade],
    [.12, .056, gold], [.48, .046, slate], [.496, .046, bronze], [.512, .046, gold],
    [.753, .046, slate], [.766, .046, gold], [.89, .046, "#425b60"], [.905, .052, bronze],
    [.932, .054, gold], [.948, .05, bronze], [.982, .044, slate], [1, .024, "#697573"], [1, 0, "#434a4b"],
  ]);
  // Two differently lit halves meet on the ridge of each compass point.
  for (let j = 0; j < 16; j++) {
    const a = j * Math.PI / 8, short = j % 2 === 1;
    const tip = short ? .43 : j % 4 ? .69 : .864;
    for (const side of [-1, 1]) {
      const color = short ? (side > 0 ? bronze : gold) : j % 4 ? (side > 0 ? jade : "#a7caba") : (side > 0 ? gold : ivory);
      const root = vertex(a, .12, .065, color);
      const wing = vertex(a + side * .18, short ? .187 : .257, .06, color);
      const end = vertex(a, tip, .06, color);
      if (side === 1) indices.push(root, end, wing);
      else indices.push(root, wing, end);
    }
  }
  for (let i = 0; i < 64; i++) {
    if (i % 16 === 0) continue;
    const a = i * Math.PI / 32, major = i % 4 === 0;
    const w = major ? .023 : .011, color = major ? ivory : gold;
    const tip = vertex(a, major ? .78 : .827, .055, color);
    indices.push(tip, vertex(a - w, .874, .055, color), vertex(a + w, .874, .055, color));
  }
  return finish();
}

// Radially cut stones meet all the way through the arch. The slight gaps
// follow the curve so the soffit has no protruding square corners.
export function archStones(curveSegments = 2) {
  const blocks: BufferGeometry[] = [];
  const count = 13, step = Math.PI / count;
  for (let j = 0; j < count; j++) {
    const key = j === 6;
    const from = step * j + .002, to = step * (j + 1) - .002;
    const outline = new Shape();
    outline.absarc(0, 0, key ? 1.16 : 1.118, from, to, false);
    outline.absarc(0, 0, key ? .871 : .885, to, from, true);
    outline.closePath();
    const depth = key ? 1.13 : 1;
    const block = new ExtrudeGeometry(outline, { depth, curveSegments, bevelEnabled: false })
      .translate(0, 0, -depth / 2);
    const tint = key ? new Color(1.47, 1.36, 1.17) : new Color().setScalar(.87 + (j % 3) * .1);
    const colors = new Float32Array(block.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    block.setAttribute("color", new Float32BufferAttribute(colors, 3));
    blocks.push(block);
  }
  const arch = mergeGeometries(blocks);
  blocks.forEach(block => block.dispose());
  return arch;
}
