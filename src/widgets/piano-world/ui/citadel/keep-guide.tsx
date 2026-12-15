"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { Vector3 } from "three";
import { climbs, freight, KEEP, keepState, seals, ways } from "../../engine/citadel";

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

function hint(p: Vector3) {
  for (const k of ways) {
    const q = KEEP.switches[k];
    if (!keepState.open.has(k) && Math.abs(q.y - p.y) < 1.3 && Math.hypot(q.x - p.x, q.z - p.z) < 5.8) return k;
  }
  if (Math.abs(p.x) < 5 && p.z > 34 && p.z < 40 && !keepState.open.has("gate")) return "locked";
  if (p.z > 52.2 && Math.abs(p.x) < 4) return "exit";
  for (const c of climbs)
    if (Math.abs(p.y - c.top) < 1 && Math.hypot(p.x - c.bottom.x, p.z - c.bottom.z) < 4 && keepState.open.has(c.way))
      return "down";
  if (Math.hypot(p.x - freight.x, p.z - freight.z) < 4.5) return keepState.open.has("lift") ? "board" : "unpowered";
  return null;
}

export function KeepGuide({ position }: { position: Vector3 }) {
  const t = useTranslations("citadel");
  const [view, set] = useState(() => ({ place: area(position), tip: hint(position), count: 0 }));
  useEffect(() => {
    const id = setInterval(() => {
      const place = area(position),
        tip = hint(position),
        count = keepState.found.size;
      set((prev) =>
        prev.place === place && prev.tip === tip && prev.count === count ? prev : { place, tip, count },
      );
    }, 180);
    return () => clearInterval(id);
  }, [position]);
  return (
    <aside className="pointer-events-none absolute top-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 whitespace-nowrap text-xs font-medium text-white md:top-6">
      <div className="flex items-center gap-3 rounded-full border border-white/20 bg-[#162539]/90 px-4 py-2 shadow-sm">
        {t(view.place)}
        <span className="text-[#ffcf69]" aria-label={t("seals")}>
          ◆ {view.count} / {seals.length}
        </span>
      </div>
      {view.tip && (
        <div role="status" className="rounded-xl bg-[#162539]/90 px-3 py-2">
          {t(view.tip)}
        </div>
      )}
    </aside>
  );
}
