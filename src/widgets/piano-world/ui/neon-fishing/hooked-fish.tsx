"use client";

import { useEffect, useMemo } from "react";
import { SHADOW_PROFILES } from "../../fishing-water";
import type { Fish } from "../../lib/neon-fishing";
import { buildFishModel } from "./models/specimen";

/** Hang the same specimen shown in the catch card from its mouth (+X). */
export default function HookedFish({ fish }: { fish: Fish }) {
  const geometry = useMemo(() => {
    const g = buildFishModel(fish);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    const visualSize = Math.min(.84, .30 + SHADOW_PROFILES[fish][1] * .214);
    const scale = visualSize / Math.max(0.01, box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
    return g.translate(-box.max.x, 0, 0).scale(scale, scale, scale).rotateZ(1.14).rotateY(0.54);
  }, [fish]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh name="hooked-specimen" geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={0.47} />
    </mesh>
  );
}
