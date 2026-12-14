import * as THREE from "three";
import type { CourseDef } from "../engine/course";
import { hash } from "./island/shared";
import { reefs } from "./encore-reef";
import { quality } from "./quality";

const TAU = 2 * Math.PI;
type Pen = CanvasRenderingContext2D;

function disc(ctx: Pen, x: number, z: number, r: number, color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, z, r, 0, TAU);
  ctx.fill();
}

function halo(ctx: Pen, x: number, z: number, r: number, color: string) {
  const light = ctx.createRadialGradient(x, z, 0, x, z, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + "00");
  disc(ctx, x, z, r, light);
}

function ring(ctx: Pen, r: number, color: string, width = .024) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}

function glint(ctx: Pen, x: number, z: number, r: number) {
  halo(ctx, x, z, r * 2.7, "#aecaff80");
  ctx.beginPath();
  ctx.moveTo(x, z - r);
  ctx.quadraticCurveTo(x, z, x + r * .72, z);
  ctx.quadraticCurveTo(x, z, x, z + r);
  ctx.quadraticCurveTo(x, z, x - r * .72, z);
  ctx.quadraticCurveTo(x, z, x, z - r);
  ctx.fillStyle = "#fff1ca";
  ctx.fill();
}

// The two families of ripples share a warped grid, like light through shallow water.
function lagoon(ctx: Pen) {
  halo(ctx, -7, 4, 11, "#077881");
  halo(ctx, 5, -7, 10, "#1674ba");
  halo(ctx, 0, 8, 8, "#337bc3");
  for (let i = 0; i < 65; i++) {
    halo(ctx, hash(i, 1) * 32 - 16, hash(i, 2) * 28 - 14, 1 + hash(i, 5) * 3,
      i % 2 ? "#55ffdd38" : "#00275172");
  }
  ctx.save();
  ctx.scale(1, .72);
  ctx.rotate(.55);
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let j = -25; j <= 25; j++) {
      for (let i = -180; i <= 180; i++) {
        const x = pass ? j : i / 7, y = pass ? i / 7 : j;
        const u = x + .27 * Math.sin(2.7 * y + x) + .44 * Math.sin(x - .83 * y);
        const v = y + .35 * Math.cos(2.5 * x - .5 * y) + .22 * Math.cos(y + x);
        if (i === -180) ctx.moveTo(u, v);
        else ctx.lineTo(u, v);
      }
    }
    ctx.lineWidth = .15;
    ctx.strokeStyle = "#52e8ef10";
    ctx.stroke();
    ctx.lineWidth = .035;
    ctx.strokeStyle = "#8cfff32b";
    ctx.stroke();
  }
  ctx.restore();
  for (const [x, z, scale] of reefs) halo(ctx, x, z, scale * 1.9, "#051538ef");
  for (let i = 0; i < 540; i++) {
    const x = hash(i, 3) * 30 - 15, z = hash(i, 4) * 20 - 10;
    disc(ctx, x, z, .012 + .035 * hash(i, 7), "#b6fff3ac");
    if (i % 14 === 0) halo(ctx, x, z, .31, "#59fffd88");
  }
}

function galaxy(ctx: Pen) {
  // A band of stardust curls through the orbits, well below the playable star trail.
  for (let i = 0; i < 2900; i++) {
    const x = hash(i, 1) * 34 - 17;
    const z = 2 + Math.sin(x * .52) * 1.5 - x * .48 + (hash(i, 2) + hash(i, 3) - 1) * 4;
    if (i < 180) halo(ctx, x, z, 1 + 3 * hash(i, 4), i % 3 ? "#923cea1e" : "#368eff25");
    else disc(ctx, x, z, .009 + .02 * hash(i, 4), "#e6c7ff88");
  }
  for (let i = 0; i < 1350; i++) {
    const x = hash(i, 6) * 34 - 17, z = hash(i, 7) * 30 - 15;
    if (i % 29 === 0) glint(ctx, x, z, .07 + .09 * hash(i, 8));
    else disc(ctx, x, z, .014 + .028 * hash(i, 8), "#c3d5ffc0");
  }
  ctx.save();
  ctx.translate(-3, 1);
  ctx.rotate(-.48);
  ctx.scale(1.7, .8);
  for (const r of [3.7, 5, 5.1, 7.9, 10.5]) {
    ring(ctx, r, "#c0b6ff78");
    const angle = r * 4;
    disc(ctx, Math.cos(angle) * r, Math.sin(angle) * r, .067, "#ffe39a");
  }
  ctx.restore();
}

function clockwork(ctx: Pen) {
  // Radial parquet with a dark seam and a narrow bevel on each stave.
  for (let i = 0; i < 48; i++) {
    ctx.rotate(TAU / 48);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -18);
    ctx.lineTo(18 * Math.tan(TAU / 48), -18);
    ctx.closePath();
    ctx.fillStyle = ["#5e3036", "#643039", "#552937", "#603034"][i % 4];
    ctx.fill();
    ctx.strokeStyle = "#280f21";
    ctx.lineWidth = .03;
    ctx.stroke();
    ctx.fillStyle = "#db825333";
    ctx.fillRect(.025, -18, .035, 18);
  }
  for (const r of [5.8, 6, 9.5, 9.6, 12.8, 13.2, 16.5]) ring(ctx, r, "#dc985b99", .047);
  disc(ctx, 0, 0, 2.24, "#301e30");
  ring(ctx, 2.19, "#a47245", .089);
  ring(ctx, 2.01, "#e5a052");
  for (let i = 0; i < 24; i++) {
    ctx.rotate(TAU / 24);
    disc(ctx, 0, -1.84, .058, "#d79653");
  }
  halo(ctx, -6, 3, 8, "#ff922738");
}

function watch(ctx: Pen) {
  disc(ctx, 0, 0, 3.72, "#261831ec");
  for (const r of [2.89, 3.52, 3.67]) ring(ctx, r, "#e89850", r === 3.67 ? .085 : .03);
  ctx.font = ".36px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffd691";
  for (const numeral of ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"]) {
    ctx.fillText(numeral, 0, -3.2);
    ctx.rotate(TAU / 12);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillRect(-.018, -2.83, .036, i % 5 === 0 ? .37 : .14);
    ctx.rotate(TAU / 60);
  }
}

function medallion(ctx: Pen, course: CourseDef) {
  const sea = course.id === "lagoon", clock = course.id === "clockwork";
  const trim = sea ? "#8fffee" : "#ffd18a";
  ctx.save();
  ctx.translate(course.start.x, course.start.z);
  if (clock) watch(ctx);
  halo(ctx, 0, 0, 3.7, sea ? "#59fff373" : clock ? "#ee882673" : "#9570fd88");
  disc(ctx, 0, 0, 1.69, sea ? "#0e6379b8" : "#221d49b3");
  ring(ctx, 1.67, trim, .044);
  ring(ctx, 1.53, trim + "9b");
  ring(ctx, 1.14, trim + "85");
  for (let i = 0; i < 16; i++) {
    ctx.rotate(TAU / 16);
    if (sea) {
      ctx.beginPath();
      ctx.moveTo(0, -.64);
      ctx.bezierCurveTo(-.73, -1.86, .73, -1.86, 0, -.64);
      ctx.fillStyle = "#51fff331";
      ctx.fill();
      ctx.strokeStyle = "#83ffecc2";
      ctx.stroke();
      disc(ctx, 0, -1.85, i % 2 ? .047 : .085, "#fff4ce");
    } else {
      const tip = i % 2 ? 1.33 : i % 4 ? 1.91 : 2.25;
      ctx.beginPath();
      ctx.moveTo(0, -tip);
      ctx.lineTo(.15, -.68);
      ctx.lineTo(0, -.47);
      ctx.lineTo(-.15, -.68);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? "#ffc98c57" : "#ffc98cc8";
      ctx.fill();
      if (i % 2 === 0) glint(ctx, 0, -tip, .13);
    }
  }
  for (let i = 0; i < 80; i++) {
    ctx.rotate(TAU / 80);
    disc(ctx, 0, -1.6, .021, trim);
  }
  ctx.restore();
}

/** Paint once in world x/z units. The whole floor shares one lit, mipmapped surface. */
export function floorMap(course: CourseDef) {
  const canvas = document.createElement("canvas");
  const size = { high: 2048, low: 1280, minimal: 768 }[quality.tier];
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 36, size / 36);
  ctx.fillStyle = course.id === "lagoon" ? "#06335b" : "#171643";
  ctx.fillRect(-18, -18, 36, 36);
  if (course.id === "lagoon") lagoon(ctx);
  else if (course.id === "clockwork") clockwork(ctx);
  else galaxy(ctx);
  medallion(ctx, course);
  const first = course.platforms[0];
  halo(ctx, first.x, first.z, first.width, "#04051bdd");
  ring(ctx, 17.64, "#e0ffff91", .055);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
