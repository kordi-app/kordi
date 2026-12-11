"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useTranslations } from "next-intl";
import { Map as MapIcon } from "lucide-react";
import { SALON_DOOR } from "../engine/neon-salon";
import { NEON_STOPS } from "../engine/neon-stops";
import { RELAYS } from "../engine/neon-relay";
import { NEON_QUAY, NEON_SHOPS } from "../engine/neon-city";
import { SPAWN } from "../engine/layout";
import { NeonActivityDialog } from "./neon-activity-dialog";
import { HUD_CHIP } from "./hud/surface";

type Point = { x: number; z: number };
const mapPoints = [
  ["neonDispatch", NEON_STOPS.neonDispatch],
  ["neonNoodles", NEON_STOPS.neonNoodles],
  ["neonRecords", NEON_STOPS.neonRecords],
  ["neonPier", NEON_STOPS.neonPier],
  ["neonArcade", NEON_STOPS.neonArcade],
  ["relay", RELAYS[0].roof],
  ["neonFishmonger", NEON_STOPS.neonFishmonger],
  ["neonTackle", NEON_STOPS.neonTackle],
  ["salon", SALON_DOOR],
] as const;
const mapX = (x: number) => (x + 34) * 5.15;
const mapY = (z: number) => (z + 23) * 4.65;

export function NeonMapButton({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("neonDistrict");
  return (
    <button
      type="button"
      {...secondaryTouchButton}
      onClick={onOpen}
      className={`${HUD_CHIP} absolute left-4 top-14 flex min-h-10 max-w-[62%] items-center gap-2 px-3 text-xs font-semibold md:left-6 md:top-16`}
    >
      <MapIcon size={15} aria-hidden />
      <span>{t("map")}</span>
    </button>
  );
}

export function NeonMap({
  position,
  onClose,
}: {
  position: Point | null;
  onClose: () => void;
}) {
  const t = useTranslations("neonDistrict");
  const player = position ?? SPAWN;
  return (
    <NeonActivityDialog title={t("map")} description={t("mapHelp")} onClose={onClose}>
      <svg aria-hidden viewBox="0 0 360 212" className="w-full rounded-lg border border-[#496675] bg-[#243541]">
        <path d={`M${mapX(NEON_QUAY.x)} 0 H360 V${mapY(NEON_QUAY.z)} H${mapX(NEON_QUAY.x)} Z`} fill="#315e71" />
        <path
          d={`M0 ${mapY(4.2)} H360 M${mapX(4)} 0 V212 M0 ${mapY(-9)} H${mapX(20)}`}
          fill="none"
          stroke="#526474"
          strokeWidth="4"
        />
        {NEON_SHOPS.map((s) => (
          <rect
            key={s.kind}
            x={mapX(s.x - s.w / 2)}
            y={mapY(s.z - s.d / 2)}
            width={s.w * 5.15}
            height={s.d * 4.65}
            rx="2"
            fill="#69818a"
          />
        ))}
        {mapPoints.map(([id, p], i) => (
          <g key={id} transform={`translate(${mapX(p.x)} ${mapY(p.z)})`}>
            <circle r="7.3" fill={id === "neonDispatch" ? "#ffe08c" : "#a6ddcf"} />
            <text y="0.5" textAnchor="middle" dominantBaseline="middle" fontSize="10" fontWeight="700" fill="#16323e">
              {i + 1}
            </text>
          </g>
        ))}
        <g transform={`translate(${mapX(player.x)} ${mapY(player.z)})`}>
          <circle r="5" fill="#f890b8" stroke="white" strokeWidth="1.6" />
        </g>
      </svg>
      <span className="flex items-center gap-2 text-xs text-[#e2e8ed]">
        <i aria-hidden className="size-2.5 rounded-full border border-white bg-[#f890b8]" />
        {t("here")}
      </span>
      <ol className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        {mapPoints.map(([id], i) => (
          <li key={id} className="flex items-baseline gap-2">
            <span className="font-mono text-xs text-[#98d9c8]">{i + 1}</span>
            {t(id)}
          </li>
        ))}
      </ol>
    </NeonActivityDialog>
  );
}
