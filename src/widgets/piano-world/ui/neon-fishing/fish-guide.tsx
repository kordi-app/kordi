"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { catchWeight, FISH, FISH_BY_SITE, fishPeriod, type Fish, type FishingLedger, type FishingSite } from "../../lib/neon-fishing";
import { FishPlate, FishSpecimen } from "./specimen-view";

export function FishGuide({ site, ledger, initialFish, now, busy, onDonate, onModel }: {
  site: FishingSite;
  ledger?: FishingLedger;
  initialFish?: Fish;
  now?: number;
  busy?: boolean;
  onDonate?: (fish: Fish) => void;
  onModel?: (fish: Fish) => void;
}) {
  const t = useTranslations("neonFishing");
  const format = useFormatter();
  const [started] = useState(Date.now);
  const weightsAt = now ?? started;
  const species: readonly Fish[] = FISH_BY_SITE[site];
  const known = (id: Fish) => !ledger || Boolean(ledger.discovered[id]);
  const [selected, setSelected] = useState<Fish>(() =>
    initialFish && species.includes(initialFish) && known(initialFish)
      ? initialFish
      : species.find(known) ?? species[0],
  );
  const discovered = species.filter(known).length;
  const donated = species.filter((id) => ledger?.donated.includes(id)).length;
  const modeled = species.filter((id) => ledger?.models.includes(id)).length;
  const chance = catchWeight(selected, weightsAt) / species.reduce((sum, id) => sum + catchWeight(id, weightsAt), 0);
  const count = ledger?.basket[selected] ?? 0;
  const period = fishPeriod(selected);
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold text-[#e8d39e]">{t(site === "stream" ? "guideStream" : site === "front" ? "guideFront" : "guideNorth")}</h3>
      {ledger && (
        <div className="grid gap-1 text-xs text-[#cbd8cf]">
          <p>{t("collectionProgress", { discovered, total: species.length, donated, modeled })}</p>
          <p>{t("collectionDisplay")}</p>
        </div>
      )}
      {known(selected) ? <FishSpecimen fish={selected} /> : (
        <div className="grid h-24 place-items-center rounded-lg border border-[#52696f] text-sm text-[#c9d8d8]">{t("unseenFish")}</div>
      )}
      {known(selected) && (
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-[#d9dbbf]">
          <span>{t("fishPrice", { price: FISH[selected].price })}</span>
          <span>{t(period === "day" ? "fishOnlyDay" : period === "night" ? "fishOnlyNight" : "fishAllDay")}</span>
          <span>{chance > 0 ? t("catchChance", {
            chance: format.number(chance, { style: "percent", maximumFractionDigits: 1 }),
          }) : t("notAvailableNow")}</span>
          {ledger && <span>{t("caughtTotal", { count: ledger.discovered[selected] ?? 0 })}</span>}
        </div>
      )}
      {ledger && known(selected) && (
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" disabled={busy || count < 1 || ledger.donated.includes(selected)}
            className="min-h-10 rounded-md border border-[#718b8e] px-2 text-[#e1eae7] disabled:opacity-55"
            onClick={() => onDonate?.(selected)}>{t(ledger.donated.includes(selected) ? "donatedFish" : "donateFish")}</button>
          <button type="button" disabled={busy || count < 3 || ledger.models.includes(selected)}
            className="min-h-10 rounded-md border border-[#718b8e] px-2 text-[#e1eae7] disabled:opacity-55"
            onClick={() => onModel?.(selected)}>{t(ledger.models.includes(selected) ? "modeledFish" : "makeFishModel")}</button>
        </div>
      )}
      <ul className="grid grid-cols-5 gap-1">
        {species.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
              className="grid min-h-14 w-full justify-items-center rounded-md border border-[#475e67] bg-[#20343f] px-0.5 py-1 text-[0.65rem] leading-tight text-[#e3eae8] hover:bg-[#294650] aria-pressed:border-[#edcf91] aria-pressed:bg-[#364a4c] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
            >
              {known(id) ? <FishPlate fish={id} className="block h-8 w-full" /> : <span aria-hidden className="grid h-8 place-items-center text-base">?</span>}
              <span className="text-balance break-keep">{known(id) ? t(id) : t("unseenFishShort")}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
