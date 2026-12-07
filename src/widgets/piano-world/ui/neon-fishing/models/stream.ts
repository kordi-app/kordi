import type { StreamFish } from "../../../lib/neon-fishing";
import { FishSculpt } from "./sculpt";

export function buildStreamFish(id: StreamFish) {
  const s = new FishSculpt();
  if (id === "crayfish") {
    s.oval([0.13, 0, 0], [0.29, 0.14, 0.18], "#ad4d37");
    for (let i = 0; i < 5; i++) {
      s.oval([-0.09 - i * 0.092, -i * 0.012, 0], [0.095, 0.12 - i * 0.01, 0.15 - i * 0.014], i % 2 ? "#aa4835" : "#bc6045");
    }
    s.fin([[-0.47, -0.06, 0], [-0.68, -0.09, -0.18], [-0.74, -0.09, 0], [-0.68, -0.09, 0.18]], "#864435");
    for (const side of [-1, 1]) {
      const z = side * 0.245;
      for (let i = 0; i < 4; i++) {
        const x = 0.18 - i * 0.105;
        s.tube([[x, -0.06, side * 0.11], [x - 0.08, -0.08, z], [x - 0.15, -0.16, z * 1.25]], [0.025, 0.018, 0.008], "#b86b49");
      }
      s.tube([[0.28, 0, z * .5], [0.42, -0.02, z], [0.52, 0, z * 1.14]], [0.05, 0.049, 0.04], "#9c432f");
      s.oval([0.60, 0.01, z * 1.15], [0.14, 0.064, 0.082], "#cd6c4a");
      s.tube([[0.62, 0.03, z * 1.22], [0.78, 0.06, z * 1.39]], [0.044, 0.014], "#b85a3e");
      s.tube([[0.35, 0.06, side * .06], [0.52, 0.10, z * .6], [0.84, 0.11, z]], [0.013, 0.011, 0.005], "#6f4130");
      s.oval([0.34, 0.095, side * .108], [0.034, 0.035, 0.031], "#231b1b");
    }
  } else {
    const trout = id === "trout";
    const height = trout ? 0.19 : 0.12;
    s.body([[-0.62, 0, .038, .035], [-0.32, 0, height * .76, .095], [0, 0, height, .135], [0.32, 0, height * .85, .125], [.54, -.015, .062, .068], [.61, -.025, .028, .032]], trout ? "#365d54" : "#5b7669", "#e3e2c1", trout ? "#aa9f7d" : "#9bbab4");
    const fin = trout ? "#829078" : "#809c96";
    s.fin([[-.57, 0, 0], [-.82, height, 0], [-.76, 0, 0], [-.82, -height, 0]], fin);
    s.fin([[-.25, height * .8, 0], [-.11, height * 1.66, 0], [.10, height * .87, 0]], fin);
    for (const side of [-1, 1]) {
      s.eye([.43, .034, side * .10], trout ? .039 : .035);
      s.fin([[.24, -.035, side * .115], [0, -.14, side * .21], [.08, -.07, side * .13]], fin);
      if (trout) for (let i = 0; i < 7; i++) {
        const x = -.31 + i * .09, z = (.096 + .028 * Math.cos(x * 4)) * side;
        s.oval([x, .045 + (i % 2) * .044, z], [.027, .014, .012], i % 2 ? "#835a4c" : "#314e40");
      }
    }
  }
  return s.finish();
}
