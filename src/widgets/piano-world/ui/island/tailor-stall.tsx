"use client";

import * as THREE from "three";
import { HALL_TAILOR } from "../../engine/hall-tailor";
import { mergeParts, paint, useBuilt } from "./shared";

type Point = [number, number, number];
const plum = "#715063",
  wine = "#98617b",
  linen = "#f2ddbc",
  brass = "#d5ac67",
  wood = "#956849",
  green = "#718c82";
function boutique() {
  const parts: THREE.BufferGeometry[] = [];
  const place = (g: THREE.BufferGeometry, p: Point, c: string) => parts.push(paint(g.translate(...p), c));
  const box = (p: Point, size: Point, c: string) => place(new THREE.BoxGeometry(...size), p, c);
  const oval = (p: Point, size: Point, c: string, roll = 0) =>
    place(new THREE.SphereGeometry(1, 17, 11).scale(...size).rotateZ(roll), p, c);
  const ring = (p: Point, r: number, d: number, c: string, scale: Point = [1, 1, 1], roll = 0) =>
    place(new THREE.TorusGeometry(r, d, 7, 26).scale(...scale).rotateZ(roll), p, c);
  const spin = (p: Point, profile: [number, number][], c: string, stretch: Point = [1, 1, 1]) =>
    place(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        28,
      ).scale(...stretch),
      p,
      c,
    );
  const cord = (path: Point[], w: number, c: string) =>
    place(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p))),
        Math.max(8, path.length * 3),
        w,
        7,
        false,
      ),
      [0, 0, 0],
      c,
    );
  // A bowed apricot-and-plum canopy, bound scallops and turned brass uprights.
  for (const x of [-1.42, 1.42]) {
    spin(
      [x, 0, -0.65],
      [
        [0.15, 0],
        [0.15, 0.12],
        [0.09, 0.16],
        [0.056, 0.3],
        [0.05, 2.12],
        [0.1, 2.17],
        [0.069, 2.3],
        [0, 2.34],
      ],
      wood,
    );
    spin(
      [x, 0, -0.65],
      [
        [0.067, 1.76],
        [0.086, 1.79],
        [0.074, 1.835],
      ],
      brass,
    );
  }
  for (let i = 0; i < 9; i++) {
    const x = -1.62 + i * 0.36,
      c = i % 2 ? linen : wine;
    const shape = new THREE.Shape();
    shape.moveTo(-1.34, 2.3);
    shape.quadraticCurveTo(-0.72, 2.78, 0.01, 2.4);
    shape.lineTo(0.36, 2.2);
    shape.lineTo(0.36, 2.16);
    shape.quadraticCurveTo(-0.67, 2.68, -1.34, 2.25);
    shape.closePath();
    const arc = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: 16 });
    // Shape coordinates are (z,y), extrusion is the width along x.
    arc.rotateY(-Math.PI / 2);
    place(arc, [x + 0.36, 0, 0], c);
    const hem = new THREE.Shape();
    hem.moveTo(0, 0);
    hem.lineTo(0.36, 0);
    hem.lineTo(0.36, -0.12);
    hem.bezierCurveTo(0.27, -0.24, 0.09, -0.24, 0, -0.12);
    hem.closePath();
    place(
      new THREE.ExtrudeGeometry(hem, { depth: 0.042, bevelEnabled: false, curveSegments: 12 }),
      [x, 2.18, 0.34],
      c,
    );
  }
  cord(
    [
      [-1.62, 2.19, 0.36],
      [-0.6, 2.19, 0.36],
      [0.59, 2.19, 0.36],
      [1.62, 2.19, 0.36],
    ],
    0.021,
    brass,
  );
  box([0, 0.49, -0.2], [2.82, 0.87, 0.66], plum);
  box([0, 0.11, -0.2], [2.92, 0.15, 0.75], wood);
  box([0, 0.95, -0.2], [2.99, 0.105, 0.81], wood);
  box([0, 0.884, 0.16], [2.9, 0.048, 0.044], brass);
  for (const x of [-0.9, 0, 0.9]) {
    box([x, 0.5, 0.148], [0.77, 0.53, 0.047], wine);
    for (const edge of [-1, 1]) box([x + edge * 0.34, 0.5, 0.18], [0.019, 0.42, 0.019], brass);
    oval([x, 0.51, 0.18], [0.032, 0.031, 0.014], brass);
  }
  // Hanging gold embroidery shears identify the boutique above the counters.
  oval([0, 2.235, 0.41], [0.365, 0.213, 0.043], wood);
  oval([0, 2.235, 0.454], [0.339, 0.187, 0.028], plum);
  for (const side of [-1, 1]) {
    ring([side * 0.085, 2.176, 0.483], 0.049, 0.012, brass, [0.78, 1, 1], -side * 0.4);
    cord(
      [
        [side * 0.071, 2.204, 0.484],
        [side * 0.019, 2.263, 0.484],
        [-side * 0.105, 2.35, 0.485],
      ],
      0.013,
      linen,
    );
  }
  oval([0, 2.273, 0.495], [0.021, 0.021, 0.012], brass);
  // A plum skirt and measuring tape on a miniature dress form.
  spin(
    [-0.89, 1.005, -0.09],
    [
      [0.145, 0],
      [0.152, 0.025],
      [0.045, 0.055],
      [0.033, 0.19],
      [0.097, 0.225],
    ],
    brass,
  );
  spin(
    [-0.89, 1.16, -0.09],
    [
      [0.223, 0],
      [0.234, 0.025],
      [0.183, 0.16],
      [0.122, 0.3],
      [0.154, 0.41],
      [0.194, 0.47],
      [0.123, 0.52],
      [0.046, 0.58],
      [0.046, 0.64],
      [0, 0.655],
    ],
    linen,
    [1, 1, 0.78],
  );
  spin(
    [-0.89, 1.16, -0.09],
    [
      [0.23, 0.003],
      [0.243, 0.035],
      [0.181, 0.18],
      [0.13, 0.303],
    ],
    green,
    [1, 1, 0.79],
  );
  spin(
    [-0.89, 1.16, -0.09],
    [
      [0.134, 0.295],
      [0.133, 0.332],
    ],
    brass,
    [1, 1, 0.82],
  );
  cord(
    [
      [-1.015, 1.641, -0.001],
      [-0.932, 1.578, 0.044],
      [-0.84, 1.479, 0.024],
      [-0.713, 1.298, -0.01],
    ],
    0.016,
    "#d7b47b",
  );
  // A calico cat in round spectacles stands at the workbench.
  oval([0.52, 1.11, -0.72], [0.32, 0.46, 0.28], "#b79880");
  oval([0.52, 1.25, -0.48], [0.27, 0.27, 0.08], green);
  oval([0.52, 1.59, -0.68], [0.338, 0.276, 0.25], "#cdab8a");
  for (const side of [-1, 1]) {
    const x = 0.52 + side * 0.224;
    const ear = new THREE.ConeGeometry(0.135, 0.27, 3).rotateY(Math.PI / 2).rotateZ(-side * 0.25);
    place(ear, [x, 1.816, -0.675], side > 0 ? "#74574e" : "#d5af89");
    oval([x, 1.815, -0.632], [0.058, 0.086, 0.041], "#c38e81", -side * 0.24);
    oval([0.52 + side * 0.118, 1.628, -0.458], [0.035, 0.046, 0.015], "#413431");
    ring([0.52 + side * 0.123, 1.622, -0.439], 0.065, 0.008, brass, [1, 0.93, 1]);
    oval([0.52 + side * 0.073, 1.527, -0.446], [0.093, 0.058, 0.037], linen);
    for (let k = 0; k < 2; k++)
      cord(
        [
          [0.52 + side * 0.1, 1.527 - k * 0.028, -0.418],
          [0.52 + side * 0.27, 1.552 - k * 0.055, -0.438],
        ],
        0.005,
        "#6d554c",
      );
  }
  cord(
    [
      [0.46, 1.623, -0.438],
      [0.52, 1.64, -0.417],
      [0.58, 1.623, -0.438],
    ],
    0.008,
    brass,
  );
  oval([0.52, 1.558, -0.404], [0.042, 0.029, 0.019], "#725049");
  // Spools, folded bolts, and an embroidered swatch on the tabletop.
  for (let i = 0; i < 3; i++) {
    const x = -0.34 + i * 0.18,
      h = 0.095 + i * 0.015;
    spin(
      [x, 1.008, 0.05],
      [
        [0.074, 0],
        [0.077, 0.018],
        [0.052, 0.026],
        [0.052, h],
        [0.076, h + 0.009],
        [0.076, h + 0.024],
        [0, h + 0.025],
      ],
      wood,
    );
    spin(
      [x, 1.008, 0.05],
      [
        [0.061, 0.025],
        [0.061, h],
      ],
      ["#cd8a85", "#8ea79d", "#b399b3"][i],
    );
  }
  for (let i = 0; i < 3; i++) oval([1.04, 1.028 + i * 0.048, -0.09], [0.3, 0.043, 0.19], [green, linen, wine][i]);
  return mergeParts(parts);
}
export function TailorStall() {
  const geometry = useBuilt(boutique);
  return (
    <mesh position={[HALL_TAILOR.x, 0, HALL_TAILOR.z]} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.77} />
    </mesh>
  );
}
