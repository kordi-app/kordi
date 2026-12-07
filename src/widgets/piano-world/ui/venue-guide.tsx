"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Vector3 } from "three";
import type { RegionId } from "../engine/regions";
import { CATHEDRAL_BELLS, ECHO_ALCOVE, JAZZ_SPOTS, LOUNGE_RECORDS, LOUNGE_REPLY, MURAL_PADS, NEON_SEQUENCE } from "../engine/venue-play";
import { HUD_CHIP } from "./hud/surface";

type Guide = "loop" | "mural" | "ring" | "echo" | "mix" | "answer" | "swing" | "bossa" | "ballad";
const RANGE: Partial<Record<RegionId, readonly { spot: { x: number; z: number }; radius: number; guide: Guide }[]>> = {
  neon: [{ spot: NEON_SEQUENCE, radius: 7, guide: "loop" }, { spot: MURAL_PADS[2], radius: 5, guide: "mural" }],
  cathedral: [{ spot: ECHO_ALCOVE, radius: 3.45, guide: "echo" },
    ...CATHEDRAL_BELLS.map((spot) => ({ spot, radius: 3.4, guide: "ring" as const }))],
  lounge: [{ spot: LOUNGE_REPLY, radius: 3.3, guide: "answer" },
    ...LOUNGE_RECORDS.map((spot) => ({ spot, radius: 1.68, guide: spot.style })),
    ...JAZZ_SPOTS.map((spot) => ({ spot, radius: 3.7, guide: "mix" as const }))],
};

export function VenueGuide({ region, position }: { region: RegionId; position: Vector3 }) {
  const t = useTranslations("venuePlay");
  const [guide, setGuide] = useState<{ region: RegionId; text: Guide } | null>(null);
  useEffect(() => {
    const spots = RANGE[region];
    if (!spots) return;
    let previous: Guide | null | undefined;
    const sync = () => {
      const next = spots.find(({ spot, radius }) => (spot.x - position.x) ** 2 + (spot.z - position.z) ** 2 < radius ** 2)?.guide ?? null;
      if (previous !== next) {
        previous = next;
        setGuide(next ? { region, text: next } : null);
      }
    };
    const timer = setInterval(sync, 180);
    return () => clearInterval(timer);
  }, [region, position]);
  if (!guide || guide.region !== region) return null;
  return <p role="status" className={`${HUD_CHIP} pointer-events-none absolute left-1/2 top-4 w-max max-w-[60%] -translate-x-1/2 break-keep px-3 py-2 text-center text-xs leading-snug md:top-6`}>
    {t(guide.text)}
  </p>;
}
