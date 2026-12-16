import { Color, MathUtils } from "three";
import { residents } from "./residents";
import { bitterling, crucian, catfish, mandarinFish } from "./coast-and-creek";
import type { StreamFish } from "../../../lib/neon-fishing";
import { sides, speckle } from "./anatomy";
import { FishSculpt, sampleBodyRing, type Point, type Ring } from "./sculpt";

const troutBody: Ring[] = [
  [-.67, 0, .045, .037], [-.52, .003, .067, .052], [-.32, .012, .123, .083],
  [-.08, .013, .182, .118], [.16, .005, .181, .126], [.32, -.008, .142, .106],
  [.47, -.017, .095, .080], [.58, -.034, .055, .054], [.63, -.041, .020, .029],
];
const minnowBody: Ring[] = [
  [-.62, 0, .028, .023], [-.48, 0, .040, .033], [-.26, .003, .072, .047],
  [-.02, .009, .100, .065], [.21, .004, .106, .068], [.37, -.004, .078, .054],
  [.48, -.007, .050, .040], [.55, .002, .020, .026],
];

function buildFreshwaterFish(s: FishSculpt, trout: boolean, bell = false) {
  const rings = trout ? troutBody : minnowBody;
  const stripe = new Color(bell ? "#ffcb54" : trout ? "#d2847c" : "#475c4c");
  const spread = trout && !bell ? .34 : .23;
  s.body(rings, bell ? "#145767" : trout ? "#3d5240" : "#58654a", "#eee0be",
    bell ? "#4ca99c" : trout ? "#9eaa86" : "#a3b7a8", (x, _y, _z, up, _angle, base) => {
      const center = bell ? .07 * Math.sin(x * 15) : trout ? -.07 * Math.sin(x * 7) : .035 * Math.sin(x * 5);
      const fade = MathUtils.smoothstep(x, -.56, -.42) * (1 - MathUtils.smoothstep(x, .23, .34));
      const band = 1 - MathUtils.smoothstep(Math.abs(up - center), .03, spread);
      return base.lerp(stripe, band * fade);
    });
  // Tiny spots are narrower than the body grid. Fit each mark to the skin.
  for (const side of sides) {
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 17; column++) {
        const seed = column * 17.13 + row * 37.51 + side;
        const grain = Math.sin(723.7 * Math.sin(seed));
        if (grain < .18 || (!trout && row < 3) || (bell && row < 2)) continue;
        const x = -.49 + .047 * (column + (row % 2) * .5 + .31 * Math.cos(seed * 21));
        const [, cy, ry] = sampleBodyRing(rings, x);
        const y = cy + ry * (-.14 + .215 * row + .078 * Math.sin(seed * 3));
        const size = Math.min(ry * .075, .005 + .005 * grain);
        const tint = bell ? "#ffe3a1" : !trout ? "#626d4d" : row < 2 ? "#763b31" : "#273931";
        speckle(s, rings, x, y, size * 1.22, size, tint, side, Math.cos(seed));
      }
    }
  }
  const h = trout ? .175 : .119;
  const root = trout ? -.63 : -.58;
  const tip = trout ? -.88 : -.85;
  const fork = trout ? -.83 : -.74;
  const fin = bell ? "#ca772f" : trout ? "#8f7762" : "#839582";
  const ray = trout ? "#66594a" : "#5a7165";
  const rim = trout ? "#ba977e" : "#acba9d";
  const sweep = (tip - root) * .55;
  s.fin([[root, .04, 0], [root + sweep, h * .76, 0], [tip + .012, h, 0], [tip, h * .82, 0],
    [fork, .006, 0], [tip + .007, -h * .84, 0], [tip + .022, -h, 0],
    [root + sweep, -h * .74, 0], [root, -.04, 0]], fin, .017, rim);
  const dorsal: Point[] = trout
    ? [[-.20, .17, 0], [-.23, .30, 0], [-.16, .295, 0], [-.05, .254, 0], [.075, .178, 0]]
    : [[-.28, .075, 0], [-.16, .185, 0], [-.095, .161, 0], [-.034, .106, 0]];
  s.fin(dorsal, fin, .014, rim);
  if (trout) s.fin([[-.54, .060, 0], [-.51, .12, 0], [-.466, .111, 0], [-.401, .083, 0]], "#7a7961", .016, rim);
  s.fin([[-.40, -h * .49, 0], [-.35, -h * 1.06, 0], [-.25, -h * 1.16, 0], [-.19, -h * .72, 0]], fin, .013, rim);

  for (const side of [-1, 1]) {
    for (const f of [-.85, -.58, -.32, .32, .58, .85]) {
      s.tube([[root - .02, f * .029, side * .011], [tip + .065, f * h * .89, side * .009]],
        [.0036, .0015], ray, 5);
    }
    for (let i = 1; i < dorsal.length - 1; i++) {
      const [x, y] = dorsal[i];
      s.tube([[x + .08, dorsal[0][1] + .008, side * .009], [x + .007, y - .014, side * .009]],
        [.0032, .0015], ray, 5);
    }
    const z = trout ? .106 : .056;
    s.fin([[.283, -.046, z * side], [.175, -.11, side * (z + .044)],
      [.019, -.136, side * (z + .066)], [.112, -.067, side * (z + .047)]], fin, .012, rim);
    s.fin([[-.043, -h * .78, side * z * .65], [-.172, -h * 1.21, side * z],
      [-.215, -h * .99, side * z], [-.122, -h * .70, side * z * .72]], fin, .011, rim);
    s.tube([[.253, -.050, z * side], [.148, -.090, side * (z + .045)],
      [.055, -.120, side * (z + .064)]], [.0036, .003, .0015], rim, 5);
    s.tube([[.34, h * .62, side * z * .61], [.30, h * .21, side * z * 1.04],
      [.305, -h * .34, side * z * .95], [.359, -h * .55, side * z * .60]],
      [.003, .0047, .0047, .002], trout ? "#65725a" : "#667e6f", 6);
    s.tube(trout
      ? [[.465, -.056, side * .073], [.549, -.061, side * .058], [.624, -.040, side * .027]]
      : [[.47, -.013, side * .039], [.546, .001, side * .025]],
      [.004, .003], "#4e584a", 6);
    s.eye(trout ? [.473, .024, side * .071] : [.413, .024, side * .047],
      trout ? .034 : .027, trout ? "#cba667" : "#dbcc96");
  }
}

function buildCrayfish(s: FishSculpt) {
  const copper = "#ac563c", seam = "#703a2b", edge = "#d28a62";
  s.body([[-.24, -.015, .085, .116], [-.15, .008, .127, .147], [-.025, .015, .150, .165],
    [.13, .016, .145, .153], [.24, .021, .105, .108], [.31, .041, .050, .071], [.40, .068, .012, .023]],
  "#924930", "#d09568", copper, (x, _y, _z, up, angle) => {
    if (x > -.13 && x < .25 && up > 0 && Math.sin(x * 186 + angle * 29) * Math.cos(x * 91 - angle * 71) > .74)
      return "#bd7855";
  });
  for (let i = 0; i < 6; i++) {
    const x = -.205 - i * .073, y = -.027 - i * .009, w = .137 - i * .011;
    s.body([[x - .077, y, w * .56, w * .82], [x - .055, y + .011, w * .74, w],
      [x - .016, y + .011, w * .77, w], [x + .015, y, w * .63, w * .91]],
    i % 2 ? "#9c4e35" : "#a8593c", "#c1835c", copper, (px, _y, _z, up) =>
      px < x - .057 && up > -.25 ? edge : undefined);
  }
  s.fin([[-.61, -.066, 0], [-.75, -.081, .053], [-.84, -.092, .031],
    [-.85, -.093, -.031], [-.75, -.081, -.053]], copper, .026, edge);

  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number): Point => [x, y, z * side];
    s.fin([p(-.60, -.066, .028), p(-.69, -.077, .133), p(-.805, -.094, .170),
      p(-.818, -.096, .110), p(-.76, -.086, .036)], "#a45642", .023, edge);
    s.fin([p(-.594, -.068, .051), p(-.63, -.076, .148), p(-.742, -.092, .216),
      p(-.782, -.094, .181), p(-.711, -.084, .091)], "#914735", .020, edge);
    s.tube([p(-.11, .15, .012), p(-.095, .14, .071), p(-.063, .081, .13), p(-.07, .008, .158)],
      [.004, .006, .006, .002], seam, 6);

    for (let i = 0; i < 4; i++) {
      const x = .16 - i * .098, sweep = .035 + i * .026, z = .265 - i * .011;
      s.tube([p(x, -.055, .096), p(x - .025, -.041, .19), p(x - sweep, -.078, z)],
        [.025, .022, .019], copper, 8);
      s.tube([p(x - sweep, -.078, z), p(x + .003 - sweep, -.151, z + .036),
        p(x - .038 - sweep, -.191, z + .074)], [.016, .012, .003], "#ba754f", 8);
    }

    const offset = side > 0 ? .027 : -.012;
    s.tube([p(.19, -.035, .095), p(.30, -.030, .191), p(.391, .002, .230),
      p(.467 + offset, .014, .268)], [.049, .055, .048, .040], "#a55237", 12);
    s.oval(p(.451 + offset, .012, .254), [.056, .048, .053], "#ba6847");
    s.body([[.458 + offset, .010, .041, .045, side * .273],
      [.521 + offset, .019, .062, .071, side * .287], [.602 + offset, .022, .063, .084, side * .301],
      [.672 + offset, .019, .042, .068, side * .305], [.702 + offset, .021, .029, .044, side * .351]],
      "#c97250", "#db966c", copper, (x, _y, _z, up, angle) =>
        up > .1 && Math.sin(x * 310 + angle * 17) * Math.cos(x * 104 - angle * 25) > .68 ? edge : undefined);
    s.tube([p(.662 + offset, .022, .352), p(.735 + offset, .024, .391),
      p(.808 + offset, .025, .384), p(.853 + offset, .025, .340)], [.043, .035, .019, .004], "#ba6044", 12);
    s.tube([p(.640 + offset, .013, .252), p(.706 + offset, .021, .232),
      p(.770 + offset, .022, .242), p(.824 + offset, .024, .282)], [.041, .033, .022, .005], "#cf7952", 12);
    for (let i = 0; i < 3; i++) {
      const x = .736 + offset + i * .026;
      s.tube([p(x, .022, .366 - i * .004), p(x + .003, .022, .345 - i * .004)], [.012, .003], edge, 6);
      s.tube([p(x - .015, .021, .255 + i * .008), p(x - .010, .021, .276 + i * .008)], [.012, .003], edge, 6);
    }

    s.tube([p(.245, .07, .061), p(.307, .098, .102)], [.023, .018], seam);
    s.eye(p(.314, .104, .107), .027, "#543623");
    s.tube([p(.28, .047, .067), p(.397, .060, .094), p(.51, .074, .144), p(.67, .105, .187),
      p(.82, .093, .208), p(.97, .04, .207)], [.015, .013, .011, .008, .004, .0018], "#a26c48");
    s.tube([p(.32, .042, .047), p(.439, .035, .061), p(.557, .015, .099)],
      [.010, .007, .0018], "#d49a6d", 7);
  }
}

export function buildStreamFish(id: StreamFish) {
  const sculpt = new FishSculpt();
  if (id in residents) residents[id as keyof typeof residents](sculpt);
  else if (id === "crayfish") buildCrayfish(sculpt);
  else if (id === "crucian" || id === "bitterling" || id === "catfish" || id === "mandarinFish") ({ bitterling, crucian, catfish, mandarinFish })[id](sculpt);
  else buildFreshwaterFish(sculpt, id === "trout" || id === "bellTrout", id === "bellTrout");
  return sculpt.finish();
}
