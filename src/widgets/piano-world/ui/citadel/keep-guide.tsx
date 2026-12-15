"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { Vector3 } from "three";

function area({ x, y, z }: Vector3) {
  if (y < 4) return "water";
  if (y < 10) return "prison";
  if (y > 56) return "top";
  if (y > 49) return "garden";
  if (y > 42 && Math.abs(x) < 19) return "span";
  if (y >= 31 && Math.abs(x) < 29 && z > -20) return "ship";
  if (y >= 31) return x > 0 ? "church" : "clock";
  if (y >= 17) return x > 0 ? "east" : "west";
  return z >= 34 ? "entry" : "yard";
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
