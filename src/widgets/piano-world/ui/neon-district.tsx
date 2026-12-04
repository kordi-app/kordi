"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Map as MapIcon } from "lucide-react";
import { DELIVERY_ROUTE, NEON_STOPS, type CourierStop } from "../engine/neon-stops";
import { RELAYS } from "../engine/neon-relay";
import { NEON_QUAY, NEON_SHOPS } from "../engine/neon-city";
import { SPAWN } from "../engine/layout";
import { fishingTransaction } from "../lib/neon-fishing-store";
import { NeonActivityDialog, NEON_ACTION } from "./neon-activity-dialog";
import { HUD_CHIP } from "./hud/surface";

export interface DeliveryRun {
  leg: number;
  started: number;
}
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
] as const;
const mapX = (x: number) => (x + 34) * 5.15;
const mapY = (z: number) => (z + 23) * 4.65;

export function NeonMapButton({ run, onOpen }: { run: DeliveryRun | null; onOpen: () => void }) {
  const t = useTranslations("neonDistrict");
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${HUD_CHIP} absolute left-4 top-14 flex min-h-10 max-w-[62%] items-center gap-2 px-3 text-xs font-semibold md:left-6 md:top-16`}
    >
      <MapIcon size={15} aria-hidden />
      <span>{run ? t("next", { stop: t(DELIVERY_ROUTE[run.leg]) }) : t("map")}</span>
    </button>
  );
}

export function NeonMap({
  run,
  position,
  onClose,
}: {
  run: DeliveryRun | null;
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
            <circle r="7.3" fill={run && DELIVERY_ROUTE[run.leg] === id ? "#ffe08c" : "#a6ddcf"} />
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

export function NeonCourier({
  stop,
  run,
  setRun,
  owner,
  onClose,
  say,
}: {
  stop: CourierStop;
  run: DeliveryRun | null;
  setRun: (run: DeliveryRun | null) => void;
  owner: string;
  onClose: () => void;
  say: (message: string) => void;
}) {
  const t = useTranslations("neonDistrict");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const target = run ? DELIVERY_ROUTE[run.leg] : null;
  const begin = () => {
    setRun({ leg: 0, started: performance.now() });
    onClose();
    say(t("next", { stop: t(DELIVERY_ROUTE[0]) }));
  };
  async function handOff() {
    if (!run || stop !== target || busy) return;
    const leg = run.leg + 1;
    if (leg < DELIVERY_ROUTE.length) {
      setRun({ ...run, leg });
      onClose();
      say(t("next", { stop: t(DELIVERY_ROUTE[leg]) }));
      return;
    }
    setBusy(true);
    try {
      const { receipt } = await fishingTransaction(owner, { type: "dispatchBonus" });
      const seconds = Math.round((performance.now() - run.started) / 1000);
      const bonus = receipt?.type === "dispatchPaid" ? t("bonus", { coins: receipt.coins }) : "";
      setRun(null);
      onClose();
      say(t("delivered", { seconds }) + bonus);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  const description =
    run && target
      ? t("routeStatus", { n: run.leg + 1, stop: t(target) })
      : t(stop === "neonDispatch" ? "jobBrief" : "noJob");
  return (
    <NeonActivityDialog title={t(stop)} description={description} onClose={busy ? () => {} : onClose}>
      <ol className="divide-y divide-white/10 border-y border-white/15">
        {DELIVERY_ROUTE.map((id, n) => (
          <li key={id} className="flex items-center justify-between py-2.5">
            <span>
              {n + 1}. {t(id)}
            </span>
            {run && n <= run.leg ? (
              <span className="text-xs text-[#b6e7d7]">{t(n < run.leg ? "done" : "nextStop")}</span>
            ) : null}
          </li>
        ))}
      </ol>
      {failed ? <p role="alert">{t("saveFailed")}</p> : null}
      {stop === "neonDispatch" ? (
        <button className={NEON_ACTION} onClick={begin}>
          {t(run ? "restartDelivery" : "accept")}
        </button>
      ) : null}
      {target && target === stop ? (
        <button disabled={busy} className={NEON_ACTION} onClick={handOff}>
          {t("handoff")}
        </button>
      ) : null}
    </NeonActivityDialog>
  );
}
