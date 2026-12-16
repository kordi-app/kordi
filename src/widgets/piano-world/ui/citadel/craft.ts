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

export function cask(segments = 24) {
  const hoop = "#363833", lid = "#9c7649", dark = "#593b25";
  const barrel = turned(segments, [
    [0, 1.21, ""], [.388, 1.21, lid], [.392, 1.27, dark], [.426, 1.28, lid],
    [.45, 1.25, hoop], [.456, 1.17, hoop], [.44, 1.16, bronze], [.489, .75, dark],
    [.514, .74, hoop], [.518, .65, hoop], [.493, .63, bronze], [.452, .18, dark],
    [.47, .16, hoop], [.462, .076, hoop], [.435, .069, bronze], [.418, 0, dark],
  ]);
  // Slightly separated staves over a dark core, recessed below the hoops.
  if (segments < 16) return barrel.finish();
  for (let i = 0; i < 16; i++) {
    const wood = ["#ad7b45", "#8b613c", "#96683d", "#9f784c", "#92603a"][i % 5];
    const a = (i + .018) * Math.PI / 8, b = (i + .982) * Math.PI / 8;
    for (const [r, y, endR, endY] of [[.453, 1.165, .508, .745], [.51, .637, .465, .17]]) {
      const start = barrel.vertex(a, r, y, wood);
      barrel.vertex(a, endR, endY, wood);
      barrel.vertex(b, r, y, wood);
      barrel.vertex(b, endR, endY, wood);
      barrel.indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
    }
  }
  return barrel.finish();
}

export function spool(segments = 28) {
  const wood = "#975e35", cord = "#d2b076", dark = "#6d4a2b";
  const profile: Profile[] = [
    [0, 1.26, ""], [.12, 1.26, dark], [.13, 1.29, gold], [.21, 1.29, bronze],
    [.22, 1.18, dark], [.63, 1.18, wood], [.67, 1.14, bronze], [.67, 1.06, dark], [.52, 1.04, wood],
  ];
  if (segments < 16) profile.push([.55, 1.03, cord], [.55, .116, cord]);
  else {
    for (let i = 0; i < 11; i++) {
      const y = 1.04 - i * .084;
      profile.push([.561, y - .02, cord], [.561, y - .055, "#bd985d"], [.52, y - .084, "#9c774a"]);
    }
  }
  profile.push([.67, .11, wood], [.67, .032, dark], [.635, 0, bronze]);
  return turned(segments, profile).finish();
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
