"use client";

import { wornRock } from "../worn-rock";
import * as THREE from "three";
import { CAVE, CAVE_PORTAL, CLIFF, CRYSTALS, hash } from "../../engine/island";
import { mergeParts, paint, useBuilt } from "./shared";

const width = CAVE.x1 - CAVE.x0;
const length = CLIFF.front - CAVE.back;

// A polished slate path. The coloured pools stay under the three playable crystals.
function slate() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 1152;
  const pen = canvas.getContext("2d")!;
  pen.scale(canvas.width / width, canvas.height / length);
  pen.fillStyle = "#10132c";
  pen.fillRect(0, 0, width, length);
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 4; j++) {
      const x = (j - (i % 2) * .5) * 1.34;
      pen.fillStyle = ["#302f54", "#2a2d50", "#263258", "#333456"][(i * 7 + j * 3) % 4];
      pen.beginPath();
      pen.roundRect(x, i * .6, 1.322, .58, .055);
      pen.fill();
      pen.fillStyle = "#708db743";
      pen.fillRect(x + .05, i * .6, 1.2, .018);
    }
  }
  pen.translate(-CAVE.x0, -CAVE.back);
  for (const { x, z, color } of [...CRYSTALS, { ...CAVE_PORTAL, color: "#b69bff" }]) {
    const glow = pen.createRadialGradient(x, z, 0, x, z, 2.45);
    glow.addColorStop(0, color);
    glow.addColorStop(.48, color + "5d");
    glow.addColorStop(1, color + "00");
    pen.fillStyle = glow;
    pen.fillRect(x - 2.5, z - 2.5, 5, 5);
    for (const r of [.62, .71, .94]) {
      pen.strokeStyle = color + "ba";
      pen.lineWidth = r === .71 ? .034 : .014;
      pen.beginPath();
      pen.arc(x, z, r, 0, Math.PI * 2);
      pen.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function geode() {
  const stone: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 24; i++) {
      const z = CLIFF.front - .38 - i * .44;
      const x = CAVE_PORTAL.x + side * (width / 2 + .15);
      const n = i + side * 30;
      const size = .46 + .19 * hash(n, 3);
      const rock = wornRock(n, 10).scale(size, size, size)
        .scale(1, 1 + hash(n, 1) * 2, 1).rotateY(i).translate(x, .1, z);
      stone.push(paint(rock, i % 3 ? "#353356" : "#494368"));
      if (i > 2) {
        const height = 2.7 + hash(n, 8) * 3.4;
        const vein = new THREE.CylinderGeometry(.42, .58, height, 5)
          .rotateY(i).translate(x + side * .1, height / 2, z);
        stone.push(paint(vein, ["#303956", "#28294b", "#343059"][i % 3]));
      }
      if (i < 4 || i % 4 !== 0) continue;
      for (let j = 0; j < 3; j++) {
        const h = .45 + hash(n + j, 5) * 1.45;
        const gem = new THREE.CylinderGeometry(.035, .15, h, 5)
          .rotateZ(side * (.13 + j * .22)).translate(x - side * .32, h * .45, z + j * .15);
        stone.push(paint(gem, ["#76a7f9", "#8062d5", "#50cccd"][j]));
      }
    }
  }
  // A carved frame behind the vortex, clear of the portal trigger.
  const { x, z } = CAVE_PORTAL;
  for (let i = 0; i < 15; i++) {
    const a = Math.PI * (i + .5) / 15;
    const block = new THREE.BoxGeometry(.29, .22, .26).rotateZ(a)
      .translate(x + 1.25 * Math.cos(a), 2.4 + 1.25 * Math.sin(a), z - .12);
    stone.push(paint(block, i % 2 ? "#7861b8" : "#52488d"));
  }
  for (const r of [1.08, 1.41]) {
    stone.push(paint(new THREE.TorusGeometry(r, .028, 6, 40, Math.PI)
      .translate(x, 2.4, z), "#ffd597"));
  }
  stone.push(paint(new THREE.OctahedronGeometry(.25).scale(.75, 1.6, .6)
    .translate(x, 3.64, z + .07), "#93ecff"));
  for (const side of [-1, 1]) {
    const px = x + side * 1.25;
    stone.push(paint(new THREE.CylinderGeometry(.16, .23, 2.4, 8)
      .translate(px, 1.2, z - .12), "#796fb0"));
    for (const y of [.25, 2.18, 2.35]) {
      stone.push(paint(new THREE.CylinderGeometry(.24, .24, .07, 8)
        .translate(px, y, z - .12), "#ffcc80"));
    }
  }
  return mergeParts(stone);
}

function starField() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const halo = ctx.createRadialGradient(256, 260, 5, 256, 260, 290);
  halo.addColorStop(0, "#bbffff");
  halo.addColorStop(.32, "#6952cc");
  halo.addColorStop(.6, "#282250");
  halo.addColorStop(1, "#121329");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = "#edfdff";
  for (let i = 0; i < 230; i++) {
    const x = 512 * hash(i, 6), y = 512 * hash(i, 7), r = .5 + hash(i, 8) ** 5 * 4;
    ctx.fillRect(x - r, y, r * 2, 1);
    ctx.fillRect(x, y - r * 1.6, 1, r * 3.2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function CrystalPassage() {
  const stars = useBuilt(starField);
  const rocks = useBuilt(geode);
  return <>
    <mesh position={[CAVE_PORTAL.x, 2.4, CAVE_PORTAL.z - .3]}>
      <planeGeometry args={[width, 4.8]} />
      <meshBasicMaterial map={stars} />
    </mesh>
    <mesh geometry={rocks}>
      <meshStandardMaterial vertexColors roughness={.36} emissive="#211836" />
    </mesh>
  </>;
}

// Solid backing behind the geode. The inward faces on the far side stay
// visible even when the camera orbits outside the narrow passage.
function lining() {
  const faces: THREE.BufferGeometry[] = [];
  const dark = new THREE.Color("#1c1835");
  const violet = new THREE.Color("#393260");
  const tone = new THREE.Color();
  for (const side of [-1, 1]) {
    const wall = new THREE.PlaneGeometry(28, 10, 64, 5).rotateY(-side * Math.PI / 2)
      .translate(CAVE_PORTAL.x + side * (width / 2 + .28), 4.9, CLIFF.front);
    const pos = wall.getAttribute("position");
    const colors = [];
    for (let i = 0; i < pos.count; i++) {
      const j = i % (wall.parameters.widthSegments + 1);
      const variation = hash(j, 29);
      pos.setX(i, pos.getX(i) + side * (variation * .26 + .12 * hash(i, 7)));
      tone.copy(dark).lerp(violet, variation * hash(i, 17));
      colors.push(tone.r, tone.g, tone.b);
    }
    wall.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    faces.push(wall);
  }
  // Rise beyond the threshold so the meadow cannot poke through the foreground.
  const base = new THREE.PlaneGeometry(36, 32, 1, 2).rotateX(-Math.PI / 2)
    .translate(CAVE_PORTAL.x, 0, CLIFF.front + .4);
  const pos = base.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, .044 + Math.max(0, pos.getZ(i) - CLIFF.front - .4) * .22);
  }
  faces.push(paint(base, "#221e41"));
  faces.push(paint(new THREE.PlaneGeometry(36, 12).translate(CAVE_PORTAL.x, 5.9, CAVE.back), "#1f1b3a"));
  return mergeParts(faces);
}

/** Keep the floor and backing outside the camera's clipping group. */
export function PassageLining({ hall }: { hall: boolean }) {
  const map = useBuilt(slate);
  const shell = useBuilt(lining);
  return <>
    <mesh position={[CAVE_PORTAL.x, .055, CAVE.back + length / 2]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[width, length]} />
      <meshStandardMaterial map={map} emissiveMap={map} emissive="white" emissiveIntensity={.54} roughness={.31} />
    </mesh>
    <mesh geometry={shell} visible={hall}>
      <meshBasicMaterial vertexColors />
    </mesh>
  </>;
}
