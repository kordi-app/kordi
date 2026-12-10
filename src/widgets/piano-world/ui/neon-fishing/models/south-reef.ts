import { BufferGeometry, Float32BufferAttribute } from "three";
import { FishSculpt, sampleBodyRing, type Point, type Ring } from "./sculpt";

/** Add enough stations to keep bold stripes sharp on the curved skin. */
export function skinRings(stations: Ring[], maxStep = 0.045): Ring[] {
  return stations.flatMap((start, i) => {
    const end = stations[i + 1];
    if (!end) return [start];
    const n = Math.ceil((end[0] - start[0]) / maxStep);
    return Array.from({ length: n }, (_, k): Ring => {
      const t = k / n;
      return sampleBodyRing(stations, start[0] + t * (end[0] - start[0]));
    });
  });
}

function sideEyes(s: FishSculpt, x: number, y: number, z: number, size: number, iris: string) {
  for (const side of [-1, 1]) s.eye([x, y, side * z], size, iris);
}

export function clownfish(s: FishSculpt) {
  const orange = "#f17823", ink = "#382e37", ivory = "#fff1ce";
  s.body(skinRings([[-.72, 0, .08, .07], [-.57, 0, .16, .11], [-.37, .015, .31, .18], [-.08, .035, .38, .23], [.25, .04, .36, .23], [.47, .03, .29, .19], [.64, .015, .15, .13], [.71, -.005, .055, .048]], .032), orange, "#ffac48", orange, (x, _y, _z, up) => {
    const bands = [[-.53 - .035 * up, .039], [-.08 - .078 * up + .045 * Math.sin((up + .3) * 3.3), .061], [.38 - .075 * up, .057]];
    for (const [center, width] of bands) {
      const d = Math.abs(x - center);
      if (d < width) return ivory;
      if (d < width + .027) return ink;
    }
  });
  // Paddle-shaped black-tipped fins; the thin inset membrane leaves a dark margin.
  s.fin([[-.66, .07, 0], [-.88, .23, 0], [-1.03, .20, 0], [-1.08, .08, 0], [-1.07, -.14, 0], [-.98, -.23, 0], [-.85, -.20, 0], [-.66, -.065, 0]], ink, .04);
  s.fin([[-.68, .06, 0], [-.87, .19, 0], [-.99, .16, 0], [-1.025, .075, 0], [-1.02, -.13, 0], [-.94, -.18, 0], [-.85, -.16, 0], [-.68, -.05, 0]], orange, .052);
  s.fin([[-.56, .14, 0], [-.53, .30, 0], [-.41, .39, 0], [-.29, .39, 0], [-.22, .34, 0], [-.14, .49, 0], [-.025, .53, 0], [.15, .49, 0], [.30, .36, 0], [.30, .26, 0]], orange, .042, ink);
  s.fin([[-.54, -.14, 0], [-.51, -.29, 0], [-.39, -.35, 0], [-.27, -.32, 0], [-.20, -.24, 0]], orange, .035, ink);
  for (const side of [-1, 1]) {
    s.fin([[.20, -.06, .19 * side], [.13, .02, .23 * side], [-.055, -.06, .33 * side], [-.12, -.16, .35 * side], [-.075, -.21, .33 * side], [.06, -.18, .27 * side]], orange, .034, ink);
    s.fin([[.25, -.19, .13 * side], [.08, -.38, .17 * side], [.02, -.38, .16 * side], [.10, -.25, .14 * side]], orange, .026, ink);
  }
  sideEyes(s, .485, .099, .172, .065, "#d48d45");
}

export function butterflyfish(s: FishSculpt) {
  const yellow = "#f2ca3f", ink = "#303444";
  s.body(skinRings([[-.72, .015, .09, .048], [-.61, .03, .24, .085], [-.47, .06, .41, .14], [-.22, .07, .52, .17], [.05, .065, .55, .19], [.28, .045, .43, .155], [.49, .015, .26, .115], [.59, -.04, .115, .075], [.80, -.084, .047, .043]], .032), yellow, "#f5d95f", "#ffe263", (x, _y, _z, up) => {
    if (Math.abs(x - (.41 - .105 * up)) < .077) return ink;
    if (x > -.53 && x < .25 && Math.abs(up) < .85 && Math.cos(29 * (x + .22 * Math.abs(up + .1))) > .61) return "#ce9741";
  });
  s.fin([[-.64, .07, 0], [-.88, .21, 0], [-1.01, .19, 0], [-1.045, -.12, 0], [-.95, -.17, 0], [-.68, -.05, 0]], "#eab845", .035, ink);
  s.fin([[-.67, .14, 0], [-.59, .42, 0], [-.36, .59, 0], [-.06, .62, 0], [.17, .58, 0], [.25, .42, 0]], yellow, .048, "#303444");
  s.fin([[-.66, -.12, 0], [-.56, -.36, 0], [-.34, -.46, 0], [-.09, -.49, 0], [.04, -.39, 0]], "#e5b23d", .035, ink);
  for (const side of [-1, 1]) {
    // Rear eyespot and real eye separated by the diagonal eye mask.
    s.oval([-.38, .25, .142 * side], [.146, .15, .035], "#fff0ce");
    s.oval([-.38, .25, .166 * side], [.112, .114, .026], ink);
    s.fin([[.23, -.05, .155 * side], [.10, -.04, .19 * side], [-.09, -.18, .30 * side], [.01, -.23, .28 * side], [.18, -.15, .21 * side]], "#dcaa40", .026);
  }
  sideEyes(s, .405, .088, .126, .053, "#927351");
}

export function seahorse(s: FishSculpt) {
  const gold = "#d49945", light = "#f0c278", darker = "#ac743f";
  const spine: Point[] = [[.11, .70, 0], [-.12, .72, 0], [-.25, .59, 0], [-.26, .39, 0], [-.14, .19, 0], [-.085, -.04, 0], [-.12, -.26, 0], [-.23, -.43, 0], [-.38, -.60, 0], [-.40, -.77, 0], [-.28, -.89, 0], [-.10, -.91, 0], [.04, -.81, 0], [.055, -.69, 0], [-.025, -.62, 0], [-.12, -.65, 0], [-.13, -.73, 0], [-.09, -.76, 0]];
  s.tube(spine, [.11, .145, .145, .13, .17, .205, .17, .11, .080, .069, .061, .053, .045, .037, .030, .025, .018, .009], gold, 12);
  // The convex breast and keel meet the tightly segmented tail beneath the neck.
  s.oval([-.05, -.015, 0], [.232, .302, .17], gold, [0, 0, .16]);
  s.tube([[.045, .24, 0], [.128, .13, 0], [.178, -.016, 0], [.137, -.146, 0], [.048, -.277, 0]],
    [.019, .03, .037, .026, .011], light, 7);
  s.oval([.002, .70, 0], [.25, .18, .15], gold, [0, 0, -.26]);
  s.tube([[.14, .69, 0], [.28, .60, 0], [.48, .51, 0], [.53, .50, 0]], [.11, .081, .053, .069], light, 10);
  s.oval([.534, .50, 0], [.024, .047, .057], darker, [0, 0, -.30]);
  // Upright coronet, bony cheek, and thin wing-like dorsal fin.
  s.tube([[-.10, .81, 0], [-.17, .95, 0], [-.16, 1.02, 0]], [.075, .06, .037], gold);
  for (const [x, z] of [[-.22, -.05], [-.18, .075], [-.08, .032]]) s.tube([[-.16, .945, 0], [x, 1.047, z]], [.043, .014], light);
  s.fin([[-.31, .38, 0], [-.40, .40, 0], [-.50, .34, 0], [-.51, .17, 0], [-.44, .09, 0], [-.28, .09, 0]], "#e5b369", .018, darker);
  for (const side of [-1, 1]) {
    for (const [x, y, r] of [[-.215, .34, .13], [-.15, .19, .16], [-.08, .04, .192], [-.08, -.10, .19], [-.12, -.24, .16], [-.20, -.38, .12], [-.29, -.5, .086]]) {
      s.tube([[x - .64 * r, y + .055, .65 * r * side], [x, y, r * side], [x + .67 * r, y - .025, .66 * r * side]], [.012, .018, .009], light, 6);
    }
    for (const [x,y] of [[-.034,.123],[.004,.012],[-.01,-.095]]) {
      s.tube([[x-.1,y+.046,.131*side],[x,y,.176*side],[x+.12,y-.041,.123*side]], [.012,.02,.009], light, 6);
    }
    s.fin([[-.085, .55, .12 * side], [-.15, .50, .23 * side], [-.22, .52, .25 * side], [-.18, .60, .19 * side]], light, .018);
  }
  for (const [x, y] of [[-.27, .64], [-.31, .47], [-.28, .24], [-.275, -.02], [-.28, -.20], [-.32, -.39]]) s.tube([[x, y, 0], [x - .071, y + .052, 0]], [.045, .005], darker, 6);
  sideEyes(s, .098, .748, .137, .065, "#e5c884");
}

export function lionfish(s: FishSculpt) {
  const red = "#aa493a", cream = "#f2d4aa", dark = "#673f3c";
  s.body(skinRings([[-.70, .005, .08, .065], [-.52, .01, .16, .095], [-.30, .035, .24, .15], [.02, .055, .34, .22], [.30, .05, .33, .235], [.52, .03, .24, .21], [.67, -.012, .145, .14], [.72, -.04, .066, .095]], .029), red, cream, "#bb5944", (x, _y, _z, up) => {
    const wav = Math.cos(27 * x + 2.05 * up + .55 * Math.sin(6 * up + 3 * x)); return wav > .39 ? cream : wav < -.65 ? dark : undefined;
  });
  s.fin([[-.68, .063, 0], [-.95, .20, 0], [-1.04, .15, 0], [-1.07, -.05, 0], [-1.0, -.22, 0], [-.89, -.23, 0], [-.68, -.05, 0]], "#c28e75", .034, dark);
  for (let i = 0;i < 9;i++) {
    const x = -.49 + i * .087, base = .21 + .12 * Math.sin(Math.PI * i / 9), top = .55 + .17 * Math.sin(Math.PI * i / 9);
    const tip: Point = [x - .20 + i * .008, top, 0];
    s.fin([[x - .07, base - .06, 0], [x, base, 0], tip, [x - .10, base + .055, 0]], "#c68670", .014);
    s.tube([[x, base - .025, 0], tip], [.024, .007], i % 2 ? cream : red, 7);
  }
  for (const side of [-1, 1]) {
    const shoulder: Point = [.22, -.055, .19 * side];
    const tips: Point[] = [[-.14, .16, .61 * side], [-.32, .13, .71 * side], [-.48, .055, .73 * side], [-.55, -.055, .73 * side], [-.56, -.18, .67 * side], [-.48, -.31, .57 * side], [-.34, -.39, .46 * side], [-.16, -.39, .35 * side]];
    for (let k = 0;k < tips.length;k++) {
      const tip = tips[k], next = tips[k + 1];
      const p: Point = [shoulder[0] + (tip[0] - shoulder[0]) * .57, shoulder[1] + (tip[1] - shoulder[1]) * .57, shoulder[2] + (tip[2] - shoulder[2]) * .57];
      if (next) s.fin([shoulder, tip, [(tip[0] + next[0]) * .47, (tip[1] + next[1]) * .46, (tip[2] + next[2]) * .46], next], k % 2 ? "#ba6953" : "#e2b290", .016);
      s.tube([shoulder, p, tip], [.023, .015, .007], k % 2 ? dark : cream, 6);
    }
    s.tube([[.46, .22, .14 * side], [.45, .31, .17 * side], [.40, .40, .21 * side]], [.036, .021, .007], cream);
    s.tube([[.60, -.09, .13 * side], [.57, -.20, .16 * side], [.49, -.29, .17 * side]], [.028, .019, .005], red);
  }
  sideEyes(s, .457, .116, .214, .062, "#dbb581");
}

/** A shaped skin marking follows both cheeks with smooth edges, even at close range. */
function ribbon(s: FishSculpt, rings: Ring[], color: string, curve: (t: number) => [number, number, number]) {
  for (const side of [-1, 1]) {
    const vertices: number[] = [], indices: number[] = [];
    for (let i = 0;i <= 42;i++) {
      const [x, centerY, halfWidth] = curve(i / 42);
      const [, cy, ry, rz, cz = 0] = sampleBodyRing(rings, x);
      for (let v = 0;v < 5;v++) {
        const y = centerY + (v / 2 - 1) * halfWidth;
        const z = rz * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)) + .003;
        vertices.push(x, y, cz + z * side);
      }
      if (i) {
        for (let v = 0;v < 4;v++) {
          const k = (i - 1) * 5 + v;
          indices.push(...(side > 0 ? [k, k + 5, k + 1, k + 1, k + 5, k + 6] : [k, k + 1, k + 5, k + 1, k + 6, k + 5]));
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    s.add(geometry, color);
  }
}

export function blueTang(s: FishSculpt) {
  const blue = "#2b5bc4", black = "#232d45", yellow = "#f4cf41";
  const rings: Ring[] = [[-.73, 0, .10, .054], [-.59, 0, .22, .10], [-.40, .025, .36, .14], [-.12, .045, .44, .185], [.16, .03, .42, .18], [.38, .015, .35, .15], [.56, -.025, .21, .12], [.65, -.043, .082, .06]];
  s.body(rings, blue, "#4788d0", blue);
  // Two black sweeps join around the distinctive cobalt oval.
  ribbon(s, rings, black, t => [-.725 + 1.08 * t, .012 + .285 * Math.sin(Math.PI * t * .88), .004 + .066 * Math.sin(Math.PI * t) ** .72]);
  ribbon(s, rings, black, t => [-.69 + .60 * t, .023 - .065 * Math.sin(Math.PI * t) + .257 * t ** 3, .018 + .044 * Math.sin(Math.PI * t)]);
  s.fin([[-.70, .075, 0], [-.95, .245, 0], [-1.00, .21, 0], [-.98, -.18, 0], [-.93, -.22, 0], [-.70, -.07, 0]], yellow, .043, black);
  s.fin([[-.66, .13, 0], [-.52, .35, 0], [-.23, .48, 0], [.02, .51, 0], [.23, .43, 0], [.40, .28, 0]], "#2f50a1", .042, black);
  s.fin([[-.62, -.12, 0], [-.48, -.32, 0], [-.24, -.42, 0], [-.035, -.42, 0], [.10, -.34, 0]], "#2957ac", .034, black);
  for (const side of [-1, 1]) {
    s.fin([[.245, -.045, .142 * side], [.09, -.08, .235 * side], [-.034, -.22, .25 * side], [.10, -.21, .20 * side], [.21, -.155, .18 * side]], "#2d4e96", .026);
    s.fin([[.025, -.15, .225 * side], [-.034, -.22, .254 * side], [.065, -.204, .22 * side]], yellow, .028);
  }
  sideEyes(s, .435, .105, .143, .06, "#cb945b");
}
