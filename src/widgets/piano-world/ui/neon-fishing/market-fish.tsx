"use client";

import { mergeParts, useBuilt } from "../island/shared";
import { buildFishModel } from "./models/specimen";
import type { Fish } from "../../lib/neon-fishing";

const DISPLAY: readonly Fish[] = ["wrasse", "herring", "pufferfish"];

export default function MarketFish() {
  const geometry = useBuilt(() =>
    mergeParts(
      DISPLAY.map((id, i) => {
        const g = buildFishModel(id);
        g.rotateX(-0.92).rotateY((i - 1) * 0.18);
        g.computeBoundingBox();
        const b = g.boundingBox!;
        const scale = Math.min(0.67 / (b.max.x - b.min.x), 0.52 / (b.max.z - b.min.z));
        const base = b.min.y * scale;
        return g.scale(scale, scale, scale).translate(20.26 + i * 0.74, 1.034 - base, 12.13);
      }),
    ),
  );
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.62} />
    </mesh>
  );
}
