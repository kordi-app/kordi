"use client";

import { useEffect, useMemo } from "react";
import type { Fish } from "../../lib/neon-fishing";
import { buildFishModel } from "./models/specimen";

/** Hang the same specimen shown in the catch card from its mouth (+X). */
export default function HookedFish({ fish }: { fish: Fish }) {
  const geometry = useMemo(() => {
    const g = buildFishModel(fish);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    const scale = 0.51 / Math.max(0.01, box.max.x - box.min.x);
    return g.translate(-box.max.x, 0, 0).scale(scale, scale, scale).rotateZ(1.14).rotateY(0.54);
  }, [fish]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh name="hooked-specimen" geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={0.47} />
    </mesh>
  );
}
