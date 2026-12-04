"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CATCH_CHANCE, FISH, FISH_BY_SITE, type Fish, type FishingSite } from "../../lib/neon-fishing";
import { FishPlate, FishSpecimen } from "./specimen-view";

export function FishGuide({ site }: { site: FishingSite }) {
  const t = useTranslations("neonFishing");
  const format = useFormatter();
  const species = FISH_BY_SITE[site];
  const [selected, setSelected] = useState<Fish>(species[0]);
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-semibold text-[#e8d39e]">{t(site === "front" ? "guideFront" : "guideNorth")}</h3>
      <FishSpecimen fish={selected} />
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-[#d9dbbf]">
        <span>{t("fishPrice", { price: FISH[selected].price })}</span>
        <span>
          {t("catchChance", {
            chance: format.number(CATCH_CHANCE[selected], {
              style: "percent",
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            }),
          })}
        </span>
      </div>
      <ul className="grid grid-cols-5 gap-1">
        {species.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={selected === id}
              onClick={() => setSelected(id)}
              className="grid min-h-14 w-full justify-items-center rounded-md border border-[#475e67] bg-[#20343f] px-0.5 py-1 text-[0.65rem] leading-tight text-[#e3eae8] hover:bg-[#294650] aria-pressed:border-[#edcf91] aria-pressed:bg-[#364a4c] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
            >
              <FishPlate fish={id} className="block h-8 w-full" />
              <span className="text-balance break-keep">{t(id)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
