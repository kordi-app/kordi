import { eyes, flankLine, forkTail, midFin, pairFin, scaleHighlights, sides, speckle } from "./anatomy";
import { sampleBodyRing, type FishSculpt, type Ring } from "./sculpt";

// Depth, half-width, tail stem, snout, dorsal rise, caudal fork.
const profiles = {
  slim:   [.105, .074, -.65, .62, .09, .54],
  salmon: [.17, .108, -.62, .58, .135, .32],
  carp:   [.246, .145, -.58, .54, .12, .46],
  long:   [.127, .112, -.72, .65, .07, .12],
  deep:   [.316, .103, -.49, .48, .16, .22],
  eel:    [.078, .076, -.93, .78, .05, .03],
  bottom: [.156, .165, -.58, .53, .105, .14],
  spiny:  [.206, .13, -.59, .58, .145, .24],
  round:  [.32, .246, -.45, .42, .08, .09],
  tuna:   [.192, .144, -.66, .62, .2, .81],
};
type Pattern = "spots" | "stripe" | "cheek" | "scales" | "bars" | "lines" | "patches" | "parr" | "plain";

function sculpt(species: string, shape: keyof typeof profiles, pattern: Pattern, back: string, flank: string, fin: string, variant: number) {
  return (s: FishSculpt) => {
    const [depth, w, root, nose, rise, fork] = profiles[shape];
    const h = depth * (.92 + variant % 6 * .035);
    const eel = shape === "eel", bottom = shape === "bottom";
    const lip = h * (bottom ? -.32 : species === "bass" ? .24 : -.08);
    const snout = shape === "slim" || shape === "tuna";
    const r: Ring[] = [
      [root, 0, h * .19, w * .16], [root * .82, 0, h * .34, w * .3],
      [root * .52, 0, h * .68, w * .65], [-.12, 0, h * .94, w * .92],
      [.09, h * .025, h, w], [nose * .54, 0, h * .87, w * .92],
      [nose * .78, lip * .45, h * (snout ? .42 : .65), w * .68],
      [nose * .94, lip, h * .29, w * .35], [nose, lip, h * .095, w * .12],
    ];
    s.body(r, back, "#f9e8c7", flank, (x, _y, _z, up) => {
      const u = (x - root) / (nose - root);
      if (pattern === "patches" && Math.sin(u * 29 + up * 2) + Math.cos(u * 11 - up * 4) > .52) return fin;
      if (pattern === "bars" && u > .14 && u < .83 && Math.cos(u * (34 + variant % 5 * 5) + up * .52) > .28 && up > -.55) return species === "sergeantMajor" ? fin : back;
      if (pattern === "stripe" && Math.abs(up - .07 * Math.sin(8 * u)) < .16) return back;

      if (species === "koi" && up > -.75) return flank;
    });
    if (pattern === "lines") {
      for (let row = -2; row <= 2; row++) {
        const points: [number, number][] = [];
        for (let i = 0; i < 20; i++) {
          const x = root * .87 + i / 19 * (.29 - root * .87);
          const [, y, height] = sampleBodyRing(r, x);
          const curve = species === "emperorAngel" ? .26 * Math.sin(i * .17) - .14 : -.04;
          points.push([x, y + height * (row * .26 + curve)]);
        }
        flankLine(s, r, points, fin, h * .048);
      }
    }
    const tail = eel ? .104 : .21 + (variant % 4) * .019;
    forkTail(s, root, tail, eel ? .062 : Math.min(.258, h * .6 + .078), fin, back, fork);
    const longFin = eel || shape === "spiny" || species === "snakehead" || shape === "deep" || shape === "carp";
    const a = root * (longFin ? .86 : .45), b = longFin ? .24 : .04;
    const edge = (x: number) => { const [, y, height] = sampleBodyRing(r, x); return y + height; };
    const rays = longFin ? 12 : 6;
    const crest = (k: number, x: number) => edge(x) + rise * (.48 + .52 * Math.sin(k / rays * 2.1));
    const web: [number,number][] = [[a, edge(a)-.018]];
    for (let k = 0; k <= rays; k++) {
      const x = a + (b - a) * k / rays;
      const tip = crest(k,x) + (shape === "spiny" && k ? .038 : 0);
      if (k && shape === "spiny") web.push([x-.046-(b-a)/rays*.55, tip-.045]);
      web.push([x-.046,tip]);
      for (const side of sides) s.tube([[x,edge(x),.009*side],[x-.04,tip-.012,.006*side]], [.0035,.0014],back,5);
    }
    for (let k=rays;k>0;k--) {
      const x = a + (b-a)*k/rays;
      web.push([x,edge(x)-.022]);
    }
    midFin(s, web, fin, back);
    if (shape === "salmon" || shape === "tuna" || species === "atkaMackerel")
      midFin(s, [[-.5, edge(-.5)], [-.48, edge(-.48) + .06], [-.38, edge(-.38)]], fin, back);
    if (shape === "tuna") for (let i = 0; i < 5; i++) {
      const x = -.59 + i * .053;
      for (const sign of sides) midFin(s, [[x, sign * edge(x)], [x, sign * (edge(x) + .038)], [x + .05, sign * edge(x + .05)]], "#eac755");
    }
    midFin(s, [[root * .72, -h * .39], [root * .75, -h * .83], [-.21, -h * 1.13], [-.13, -h * .89]], fin, back);
    pairFin(s, [[.19, 0, w * .88], [.06, -.038, w * 1.27], [bottom ? -.09 : -.035, -h * .72, w * 1.52], [.18, -h * .43, w * .85]], fin, flank);
    if (!eel) pairFin(s, [[.12, -h * .8, .03], [-.04, -h * 1.32, .075], [.02, -h * .88, .04]], fin);
    if (pattern === "scales" || shape === "carp") scaleHighlights(s, r, -.37, .23, .052, "#ffe4a9");
    const eye = nose * .722;
    eyes(s, r, eye, h * .22, species === "squirrelfish" ? .064 : Math.min(.046, h * .14 + .015), "#f5c469");
    flankLine(s, r, [[nose - .003, lip], [eye + .03, lip - .015], [eye, lip - .008]], "#382d35", .006);
    flankLine(s, r, [[eye - .107, h * .49], [eye - .15, 0], [eye - .1, -h * .61]], back, .007);
    for (const side of sides) {
      if (pattern === "cheek") speckle(s, r, .19, h * .25, .064, .034, fin, side);
      if (pattern === "spots" || pattern === "parr") {
        const parr = pattern === "parr";
        const n = parr ? 7 : 17;
        for (let i = 0; i < n; i++) {
          const x = -.39 + i * .68 / n;
          speckle(s, r, x, h * (parr ? .02 : .4 * Math.sin(i * 4)), parr ? .032 : .014, h * (parr ? .33 : .09), parr ? back : fin, side);
        }
      }
      if (shape === "carp" || species === "loach" || species === "spinedLoach" || species === "bullhead" || species === "gudgeon")
        s.tube([[nose - .02, lip, .024 * side], [nose + .04, lip - .03, .062 * side],
          [nose - .04, lip - .07, (species === "bullhead" ? .31 : .105) * side]], [.008, .005, .001], back, 6);
    }
  };
}

export const residents = {
  stripedShiner: sculpt("stripedShiner", "slim", "bars", "#326574", "#b6dbea", "#fa7960", 0),
  darkChub: sculpt("darkChub", "slim", "stripe", "#383648", "#bbb6c5", "#ffa550", 1),
  ayu: sculpt("ayu", "salmon", "cheek", "#365b50", "#d0e3d5", "#f7ca50", 2),
  lenok: sculpt("lenok", "salmon", "spots", "#4b463c", "#ceb988", "#b43a33", 3),
  cherrySalmon: sculpt("cherrySalmon", "salmon", "parr", "#25444e", "#b8d3cd", "#fc8480", 4),
  carp: sculpt("carp", "carp", "scales", "#614332", "#c4964d", "#da7a32", 5),
  koi: sculpt("koi", "carp", "patches", "#dbddda", "#fff0d9", "#f34422", 6),
  grassCarp: sculpt("grassCarp", "long", "scales", "#375344", "#98af73", "#c6a568", 7),
  silverCarp: sculpt("silverCarp", "deep", "plain", "#435161", "#c3d6da", "#7d9ead", 8),
  loach: sculpt("loach", "eel", "spots", "#6b5031", "#c39e59", "#694432", 9),
  spinedLoach: sculpt("spinedLoach", "long", "parr", "#61452b", "#d9ac64", "#6c4027", 10),
  gudgeon: sculpt("gudgeon", "bottom", "spots", "#76624c", "#e3c396", "#885630", 11),
  perch: sculpt("perch", "spiny", "bars", "#354c34", "#bbd464", "#ff6b30", 12),
  bluegill: sculpt("bluegill", "deep", "cheek", "#294559", "#639f89", "#f8a635", 13),
  bass: sculpt("bass", "spiny", "stripe", "#395438", "#a9b567", "#738b52", 14),
  snakehead: sculpt("snakehead", "long", "patches", "#3b4134", "#a39862", "#392f28", 15),
  riverEel: sculpt("riverEel", "eel", "plain", "#283934", "#708074", "#ddca88", 16),
  bullhead: sculpt("bullhead", "bottom", "stripe", "#635038", "#e3b243", "#664327", 17),
  icefish: sculpt("icefish", "slim", "plain", "#90acba", "#d4fafb", "#b8d1de", 18),
  shiner: sculpt("shiner", "slim", "stripe", "#54523b", "#d4c793", "#715b40", 19),
  capelin: sculpt("capelin", "salmon", "stripe", "#28424d", "#afcbd1", "#95b55b", 20),
  atkaMackerel: sculpt("atkaMackerel", "spiny", "bars", "#284550", "#c6aa42", "#302f34", 21),
  sablefish: sculpt("sablefish", "long", "plain", "#1a1d2b", "#576886", "#a0adc8", 22),
  lumpfish: sculpt("lumpfish", "round", "spots", "#314859", "#6699a3", "#ff8157", 23),
  bonito: sculpt("bonito", "tuna", "lines", "#172942", "#91bad0", "#4677a6", 24),
  yellowTang: sculpt("yellowTang", "deep", "plain", "#f7ad0b", "#ffe83a", "#ffc315", 25),
  emperorAngel: sculpt("emperorAngel", "deep", "lines", "#153881", "#2378d7", "#fdd23e", 26),
  sergeantMajor: sculpt("sergeantMajor", "deep", "bars", "#455468", "#f7e369", "#223449", 27),
  squirrelfish: sculpt("squirrelfish", "spiny", "lines", "#93243a", "#ff6353", "#ffe3b2", 28),
  barracuda: sculpt("barracuda", "slim", "bars", "#243d52", "#a0c2cb", "#415973", 29),
};
