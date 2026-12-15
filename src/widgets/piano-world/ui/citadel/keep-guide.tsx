"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { Vector3 } from "three";

function area({ x, y, z }: Vector3) {
  if (y > 56) return "top";
  if (x > 20 && z < -33 && y >= 47) return "works";
  if (y > 49) return "garden";
  if (y > 42) return "span";
  if (x < -12 && z < -23 && y < 49) return "dock";
  if (y < 5) return "water";
  if (x < 9 && z < -8 && y < 14) return "hull";
  if (y < 10) return "prison";
  if (x > 23 && z < -2 && y >= 25) {
    if (y > 36) return "gallery";
    return x < 29 && z > -13 ? "window" : "church";
  }
  if (x > 13 && z < -4 && y < 26) return "cargo";
  if (y >= 31 && x >= -21 && x <= 6) return "ship";
  if (x < -22 && y >= 30) return "clock";
  if (x < -20 && z > 23) return "loft";
  if (y >= 17) return x > 0 ? "east" : "west";
  if (z >= 45) return "entry";
  return z >= 27 || (x < 0 && z >= 25) ? "gate" : "yard";
}

export function KeepGuide({ position }: { position: Vector3 }) {
  const t = useTranslations("citadel");
  const [place, setPlace] = useState(() => area(position));
  useEffect(() => {
    const id = setInterval(() => setPlace(area(position)), 180);
    return () => clearInterval(id);
  }, [position]);
  return (
    <aside className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/20 bg-[#162539]/90 px-4 py-2 text-xs font-medium text-white shadow-sm md:top-6">
      {t(place)}
    </aside>
  );
}
