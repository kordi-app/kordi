"use client";

import { useTranslations } from "next-intl";
import { useLabelTexture } from "../label-texture";

function TrailSign({ x, z, label }: { x: number; z: number; label: string }) {
  const { texture, aspect } = useLabelTexture(label, { background: "#395c58", color: "#fff4d0" });
  const width = aspect * 0.52;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.65, 0]} castShadow>
        <cylinderGeometry args={[0.085, 0.115, 1.3, 10]} />
        <meshStandardMaterial color="#86674b" />
      </mesh>
      <mesh position={[0, 1.32, 0]} castShadow>
        <boxGeometry args={[width + 0.14, 0.62, 0.13]} />
        <meshStandardMaterial color="#ae8059" />
      </mesh>
      <mesh position={[0, 1.32, 0.073]}>
        <planeGeometry args={[width, 0.52]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

export function FishingTrailSigns() {
  const t = useTranslations("neonDistrict");
  return (
    <>
      <TrailSign x={3.4} z={-7.5} label={"↑ " + t("shoreSign")} />
      <TrailSign x={3.25} z={-29} label={t("shoreSign") + " →"} />
      <TrailSign x={17.7} z={-30.5} label={"↑ " + t("shoreSign")} />
    </>
  );
}
