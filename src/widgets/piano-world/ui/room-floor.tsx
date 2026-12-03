"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

export type RoomFloorStyle = "tile" | "stone" | "wood";

function floorTexture(style: RoomFloorStyle) {
  const canvas = document.createElement("canvas");
  const size = 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const columns = style === "wood" ? 8 : 4;
  const rows = style === "wood" ? 2 : 4;
  const w = size / columns;
  const h = size / rows;
  for (let col = -1; col <= columns; col++) {
    const x = col * w;
    const offset = style === "wood" ? (col & 1) * h / 2 : 0;
    for (let row = -1; row <= rows; row++) {
      const y = row * h + offset;
      const tone = 232 + ((col + columns) * 17 + (row + rows) * 13) % 20;
      const edge = style === "tile" ? 172 : 202;
      const fill = ctx.createLinearGradient(x, y, x + w, y);
      fill.addColorStop(0, `rgb(${edge} ${edge} ${edge})`);
      fill.addColorStop(0.04, `rgb(${tone} ${tone} ${tone})`);
      fill.addColorStop(0.92, `rgb(${tone} ${tone} ${tone})`);
      fill.addColorStop(1, `rgb(${edge} ${edge} ${edge})`);
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = style === "tile" ? "#b0b0b0" : "#cdcdcd";
      ctx.fillRect(x, y, w, 1);
      if (style === "wood") {
        ctx.fillStyle = "rgba(100,100,100,0.07)";
        for (let grain = 1; grain < w - 1; grain += 3) {
          ctx.fillRect(x + grain, y + 2, 1, h - 4);
        }
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(400 / 8, 300 / 8);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function RoomFloor({ color, style }: { color: string; style?: RoomFloorStyle }) {
  const map = useMemo(() => style ? floorTexture(style) : null, [style]);
  useEffect(() => () => map?.dispose(), [map]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[400, 300]} />
      <meshStandardMaterial color={color} map={map} roughness={style === "tile" ? 0.7 : 0.92} />
    </mesh>
  );
}
