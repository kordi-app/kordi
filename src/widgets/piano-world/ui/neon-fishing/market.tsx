"use client";

import { lazy, Suspense } from "react";
import * as THREE from "three";
import { HALL_FRONT_PIER, HALL_PIER, type HallPier } from "../../engine/hall-pier";
import { hash, mergeParts, paint, useBuilt } from "../island/shared";

const MarketFish = lazy(() => import("./market-fish"));

type Point = [number, number, number];
const wood = "#865a49",
  brass = "#dba963",
  iron = "#374659",
  teal = "#397775",
  cream = "#f4dab1";

// Four lengths of weathered timber. The white margin leaves the fittings untinted.
function timber() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(0, 112 * i);
    const bevel = ctx.createLinearGradient(0, 0, 0, 112);
    bevel.addColorStop(0, "#ba9078");
    bevel.addColorStop(.1, "#fffbea");
    bevel.addColorStop(.92, "#f9ecdf");
    bevel.addColorStop(1, "#b59987");
    ctx.fillStyle = bevel;
    ctx.fillRect(0, 0, 512, 112);
    const knot = hash(i, 7) * 350 + 76;
    for (let j = 0; j < 50; j++) {
      const start = hash(j, 3 + i) * 720 - 260;
      const y = hash(j, i + 4) * 104 + 4;
      ctx.beginPath();
      for (let x = start; x < start + 260; x += 4) {
        const warp = 14 * Math.exp(-(((x - knot) / 39) ** 2 + ((y - 58) / 25) ** 2));
        ctx.lineTo(x, y + Math.sign(y - 58) * warp + 2.3 * Math.sin(x / 44 + j * .08));
      }
      ctx.lineWidth = 1 + hash(j, 15) * 3;
      ctx.strokeStyle = j % 3 ? "#965c393d" : "#ffffffaa";
      ctx.stroke();
    }
    ctx.fillStyle = "#995c3980";
    ctx.beginPath();
    ctx.ellipse(knot, 58, 14, 6, 0, 0, 2 * Math.PI);
    ctx.fill();
    for (const x of [12, 500]) {
      ctx.fillStyle = "#65504a";
      ctx.beginPath();
      ctx.ellipse(x, 56, 3.5, 10, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Each location is baked into one vertex-coloured mesh. */
function buildMarket(location: "pier" | "market", pier: HallPier = HALL_PIER) {
  const parts: THREE.BufferGeometry[] = [];
  let ox = 0,
    oz = 0;
  function place(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string) {
    if (location === "pier") {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, .5, .055);
    }
    parts.push(paint(g.translate(ox + x, y, oz + z), color));
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    place(new THREE.BoxGeometry(w, h, d), x, y, z, c);
  }
  function oval(x: number, y: number, z: number, w: number, h: number, d: number, c: string) {
    place(new THREE.SphereGeometry(1, 12, 8).scale(w, h, d), x, y, z, c);
  }
  function beam(a: Point, b: Point, base: number, tip: number, color: string, sides = 8) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new THREE.CylinderGeometry(tip, base, dir.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    place(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, color);
  }
  function float(x: number, y: number, z: number, scale: number) {
    beam([x, y - 0.18 * scale, z], [x, y + 0.38 * scale, z], 0.026 * scale, 0.018 * scale, cream);
    oval(x, y, z, 0.105 * scale, 0.16 * scale, 0.105 * scale, cream);
    oval(x, y + 0.085 * scale, z, 0.1 * scale, 0.105 * scale, 0.1 * scale, "#e66760");
  }

  if (location === "pier") {
    const front = pier === HALL_FRONT_PIER;
    const land = -pier.length;
    const { tip, platformStart } = pier;
    const grain = pier.deep ? ["#ad8562", "#b9916b", "#a87a55"]
      : front ? ["#c49a6e", "#cfa879", "#bc9369"] : ["#936854", "#886350", "#996f57"];
    let plankIndex = 0;
    function plank(x: number, z: number, width: number, length: number, color: string) {
      const board = new THREE.BoxGeometry(width, .1, length);
      const { position, uv } = board.attributes;
      const n = plankIndex++;
      for (let i = 0; i < position.count; i++) {
        const along = position.getZ(i) / length;
        const across = position.getX(i) / width;
        uv.setXY(i, .5 + (n % 2 ? along : -along), 1 - (112 * (n % 4 + .5) + 108 * across) / 512);
      }
      parts.push(paint(board.translate(x, .017, z), color));
    }
    for (const [start, end, width] of [[land, platformStart, pier.width], [platformStart, tip, pier.platformWidth]]) {
      const count = Math.ceil((end - start) / 0.31);
      const spacing = (end - start) / count;
      for (let i = 0; i < count; i++) {
        const x = start + (i + 0.5) * spacing;
        if (front) {
          // Stagger plank joints across the broad terrace, as on a working timber pier.
          let left = -width / 2;
          for (let joint = left + 2.6 + (i % 3) * 1.1; left < width / 2; joint += 5.1) {
            const right = Math.min(joint, width / 2);
            plank(x, (left + right) / 2, spacing - .011, right - left - .014, grain[(i + Math.floor(joint + width)) % 3]);
            left = right;
          }
        } else {
          plank(x, 0, spacing - .011, width, grain[i % 3]);
        }
      }
      const posts = Math.ceil((end - start) / 2.7);
      for (const side of [-1, 1]) {
        const z = side * (width / 2 - 0.12);
        box((start + end) / 2, -0.11, z, end - start, 0.21, 0.16, "#684f48");
        for (let i = 0; i <= posts; i++) {
          const x = start + 0.13 + (end - start - 0.26) * i / posts;
          beam([x, -0.73, z], [x, 0.67, z], 0.095, 0.08, front ? "#528d89" : wood);
          beam([x, 0.61, z], [x, 0.69, z], 0.11, 0.11, front ? "#fff0ca" : brass);
          if (i === posts) continue;
          const next = x + (end - start - 0.26) / posts;
          beam([x, 0.5, z], [(x + next) / 2, 0.37, z], 0.025, 0.025, "#bfa98b");
          beam([(x + next) / 2, 0.37, z], [next, 0.5, z], 0.025, 0.025, "#bfa98b");
        }
      }
    }
    for (const side of [-1, 1]) {
      const inner = side * (pier.width / 2 - 0.12), outer = side * (pier.platformWidth / 2 - 0.12);
      box(platformStart + 0.07, -0.015, (inner + outer) / 2, 0.16, 0.15, Math.abs(outer - inner), wood);
      const mid = (inner + outer) / 2;
      beam([platformStart + 0.13, 0.5, inner], [platformStart + 0.13, 0.37, mid], 0.025, 0.025, "#bfa98b");
      beam([platformStart + 0.13, 0.37, mid], [platformStart + 0.13, 0.5, outer], 0.025, 0.025, "#bfa98b");
    }
    if (pier.deep) {
      // Matching blue pennants mark the entrance and the far end from either bank.
      for (const [x, z] of [[land + .35, pier.width / 2 - .12], [platformStart + .22, -pier.platformWidth / 2 + .12]]) {
        const side = Math.sign(z);
        beam([x, 0, z], [x, 2.75, z], .069, .047, "#28596a");
        oval(x, 2.78, z, .09, .09, .09, brass);
        for (const [a, b, color] of [[0, .2, "#167fba"], [.2, .38, "#fff0ca"], [.38, 1, "#167fba"]] as const) {
          const cloth = new THREE.BoxGeometry(.025, .67, 1, 1, 1, 6);
          const vertices = cloth.attributes.position;
          for (let i = 0; i < vertices.count; i++) {
            const t = THREE.MathUtils.lerp(a, b, .5 + vertices.getZ(i));
            vertices.setXYZ(i, vertices.getX(i) + .13 * Math.sin(t * 5),
              vertices.getY(i) * (1 - .97 * t) - t * .14, .04 + t * 1.19);
          }
          if (side < 0) cloth.rotateY(Math.PI);
          cloth.computeVertexNormals();
          place(cloth, x, 2.32, z, color);
        }
      }
      for (const side of [-1, 1]) {
        box(tip - .18, -.22, side * 1.7, .32, .36, 2.8, "#24617a");
        box(tip - .18, -.15, side * 1.7, .34, .07, 2.82, cream);
      }
    }
    if (front || pier.deep) {
      // Keep the open casting edge continuous, with crossbeams and pilings below the floor.
      for (const x of [platformStart + 0.25, (platformStart + tip) / 2, tip - 0.18]) {
        box(x, -0.145, 0, 0.22, 0.22, pier.platformWidth - 0.2, wood);
        for (const fraction of [-0.36, -0.12, 0.12, 0.36]) {
          const z = pier.platformWidth * fraction;
          beam([x, -0.8, z], [x, -0.17, z], 0.13, 0.12, "#496f69");
        }
      }
    }
    if (front) {
      // Two rescue rings on the seaward rail mark the lighter, south-beach boardwalk.
      for (const x of [land + 0.5, 0.7]) {
        const z = -(x < platformStart ? pier.width : pier.platformWidth) / 2 + 0.12;
        box(x, 0.57, z, 0.10, 1.05, 0.35, "#44766e");
        for (let i = 0; i < 8; i++) {
          const arc = new THREE.TorusGeometry(0.29, 0.078, 8, 12, Math.PI / 4);
          arc.rotateZ(i * Math.PI / 4).rotateY(Math.PI / 2);
          place(arc, x + 0.085, 0.69, z, i % 2 ? "#fff1ca" : "#db6944");
        }
      }
    }
    // Coil the lines beside the rails, leaving the middle open for casting.
    for (const side of [-1, 1]) {
      const x = tip - .93, z = side * (pier.platformWidth / 2 - 1.25);
      beam([x, .07, z], [x, .49, z], .14, .13, teal);
      beam([x, .46, z], [x, .55, z], .18, .18, brass);
      for (let i = 0; i < 5; i++) {
        const line = new THREE.TorusGeometry(.19 + i * .085, .043, 6, 24).rotateX(Math.PI / 2);
        place(line, x, .116 + .012 * Math.sin(i), z, i % 2 ? "#ffe8b0" : "#d99e63");
      }
      for (let j = 0; j < 3; j++) {
        const cx = x - .44 + j * .34, cz = z - side * (.93 + .16 * Math.sin(j * 4));
        for (let k = -3; k <= 3; k++) {
          const a = k * .28 + j;
          beam([cx, .09, cz], [cx + .22 * Math.cos(a), .12, cz + .22 * Math.sin(a)],
            .018, .045, k % 2 ? "#ffb598" : "#fff2d6", 5);
        }
      }
    }
    // The rack rests against the rail so the center aisle always stays clear.
    const rack = pier.rackOffset;
    box(0, 0.24, rack, 1.66, 0.19, 0.32, iron);
    box(0, 0.79, rack, 1.6, 0.09, 0.24, wood);
    for (const x of [-0.73, 0.73]) box(x, 0.46, rack, 0.12, 0.87, 0.16, wood);
    for (let i = 0; i < 3; i++) {
      const x = -0.55 + i * 0.52,
        z = rack - 0.09 + i * 0.057,
        h = 1.62 + 0.14 * i;
      beam([x, 0.23, z], [x + 0.07, 0.89, z], 0.052, 0.042, brass);
      beam([x + 0.07, 0.89, z], [x + 0.29, h, z], 0.041, 0.018, teal);
      beam([x + 0.29, h, z], [x + 0.6, h + 0.21, z], 0.021, 0.012, cream);
      oval(x + 0.02, 0.64, z - 0.045, 0.082, 0.097, 0.068, brass);
      beam([x + 0.6, h + 0.21, z], [x + 0.62, h - 0.31, z], 0.009, 0.009, cream);
      float(x + 0.62, h - 0.4, z, 0.72);
    }
    return mergeParts(parts);
  }

  // The fishmonger faces the customer over an ice-filled slate counter.
  ox = 21;
  oz = 11.9;
  box(0, 0.47, 0.15, 2.56, 0.86, 0.8, teal);
  box(0, 0.1, 0.15, 2.72, 0.13, 0.88, iron);
  for (let i = 0; i < 12; i++) box(-1.17 + i * 0.215, 0.51, 0.568, 0.026, 0.65, 0.033, "#55918a");
  box(0, 0.93, 0.15, 2.82, 0.14, 0.98, wood);
  box(0, 1.006, 0.21, 2.44, 0.045, 0.64, "#b9dfdf");
  for (const x of [-1.26, 1.26]) box(x, 1.26, -0.34, 0.095, 2.46, 0.095, brass);
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? cream : "#428b89",
      x = -1.26 + i * 0.36;
    box(x, 2.42, -0.04, 0.36, 0.09, 1.27, c);
    box(x, 2.32, 0.565, 0.36, 0.18, 0.075, c);
    oval(x, 2.22, 0.565, 0.18, 0.063, 0.039, c);
  }
  // Seal pup NPC, with button nose, sailor cap, canvas apron and flippers.
  const fur = "#a6a4aa";
  oval(0, 1.05, -0.34, 0.41, 0.55, 0.33, fur);
  oval(0, 1.11, -0.09, 0.34, 0.4, 0.1, "#36576a");
  box(0, 1.11, 0.012, 0.23, 0.14, 0.023, brass);
  oval(0, 1.67, -0.34, 0.41, 0.36, 0.32, fur);
  for (const s of [-1, 1]) {
    oval(s * 0.38, 1.13, -0.21, 0.11, 0.25, 0.14, fur);
    oval(s * 0.151, 1.72, -0.057, 0.046, 0.058, 0.023, "#2c3441");
    oval(s * 0.143, 1.74, -0.036, 0.014, 0.013, 0.009, "#fff4dd");
    oval(s * 0.086, 1.58, -0.032, 0.13, 0.095, 0.065, cream);
    for (let i = 0; i < 2; i++)
      beam(
        [s * 0.12, 1.58 - i * 0.035, 0.015],
        [s * (0.28 + i * 0.025), 1.61 - i * 0.065, 0.022],
        0.009,
        0.006,
        "#57545b",
      );
  }
  oval(0, 1.646, 0.037, 0.064, 0.048, 0.035, "#353541");
  oval(0, 1.965, -0.35, 0.31, 0.13, 0.26, cream);
  oval(0, 1.935, -0.21, 0.32, 0.046, 0.22, "#344c61");
  oval(0, 1.976, 0.005, 0.047, 0.047, 0.016, brass);

  // Tackle bench, pegboard with reels, lure cards and a spool of blue line.
  ox = 27.5;
  oz = 7.19;
  box(0, 0.44, 0, 1.91, 0.82, 0.7, "#7a5746");
  box(0, 0.91, 0, 2.14, 0.14, 0.89, wood);
  box(0, 1.4, -0.25, 1.94, 0.98, 0.12, "#385762");
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 3; j++) oval(-0.81 + i * 0.18, 1.15 + j * 0.22, -0.179, 0.018, 0.018, 0.016, "#b68b62");
  for (let i = 0; i < 3; i++) {
    const x = -0.61 + i * 0.58;
    box(x, 1.46, -0.147, 0.37, 0.52, 0.042, cream);
    box(x, 1.655, -0.115, 0.37, 0.09, 0.037, ["#b45d58", teal, "#c38a47"][i]);
    float(x, 1.43, -0.08, 0.64);
  }
  beam([-0.52, 1.06, 0.2], [-0.2, 1.06, 0.2], 0.105, 0.105, brass);
  for (const x of [-0.52, -0.23]) beam([x, 1.06, 0.2], [x + 0.035, 1.06, 0.2], 0.15, 0.15, iron);
  for (let i = 0; i < 5; i++)
    beam([0.15 + i * 0.12, 1.035, 0.24], [0.19 + i * 0.12, 1.035, -0.05], 0.028, 0.014, teal);
  return mergeParts(parts);
}

export function NeonFishingMarket() {
  const geometry = useBuilt(() => buildMarket("market"));
  return (
    <>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.78} metalness={0.08} />
      </mesh>
      <Suspense fallback={null}><MarketFish /></Suspense>
    </>
  );
}

/** Local +X follows the boardwalk from the beach out into the sea. */
export function HallFishingPier({ pier }: { pier: HallPier }) {
  const geometry = useBuilt(() => buildMarket("pier", pier));
  const map = useBuilt(timber);
  return (
    <mesh
      name="fishing-deck"
      position={[pier.x, 0, pier.z]}
      rotation={[0, pier.angle, 0]}
      geometry={geometry}
      receiveShadow
    >
      <meshStandardMaterial map={map} vertexColors roughness={0.72} metalness={0.06} />
    </mesh>
  );
}
