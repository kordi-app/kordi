"use client";

import { useRef, useState } from "react";
import { FishSymbol } from "lucide-react";
import { NoteAmount } from "../hud/note-balance";
import { worldNow } from "../../world-clock";
import { useFormatter, useTranslations } from "next-intl";
import { catchWeight, FISH, FISH_BY_SITE, SPRING_FISH, fishPeriod, type Fish, type FishingLedger, type FishingSite } from "../../lib/neon-fishing";
import { fishGrade, reelRange, type FishingFood, type FishingHabitat } from "../../lib/fishing-encounter";
import { FishPlate, FishSpecimen } from "./specimen-view";
import book from "./collection.module.css";
import journal from "./journal.module.css";

export function FishGuide({ site, spring = false, ledger, initialFish, now, busy, onDonate, onModel }: {
  site: FishingSite;
  spring?: boolean;
  ledger?: FishingLedger;
  initialFish?: Fish;
  now?: number;
  busy?: boolean;
  onDonate?: (fish: Fish) => void;
  onModel?: (fish: Fish) => void;
}) {
  const t = useTranslations("neonFishing");
  const format = useFormatter();
  const [started] = useState(() => worldNow());
  const weightsAt = now ?? started;
  const species: readonly Fish[] = spring ? SPRING_FISH : FISH_BY_SITE[site];
  const known = (id: Fish) => !ledger || Boolean(ledger.discovered[id]);
  const [selected, setSelected] = useState<Fish>(() =>
    initialFish && species.includes(initialFish) && known(initialFish)
      ? initialFish
      : species.find(known) ?? species[0],
  );
  const detail = useRef<HTMLDivElement>(null);
  const discovered = species.filter(known).length;
  const donated = species.filter((id) => ledger?.donated.includes(id)).length;
  const modeled = species.filter((id) => ledger?.models.includes(id)).length;
  const chance = catchWeight(selected, weightsAt) / species.reduce((sum, id) => sum + catchWeight(id, weightsAt), 0);
  const count = ledger?.basket[selected] ?? 0;
  const period = fishPeriod(selected);
  const activity = t(period === "day" ? "fishOnlyDay" : period === "night" ? "fishOnlyNight" : "fishAllDay");
  const habitat = spring ? "spring" : FISH[selected].habitat as FishingHabitat;
  const food = t(`food_${FISH[selected].food as FishingFood}`);
  return (
    <div className={book.frame}>
      <div className={book.collection}>
        <h3 className={book.place}>{t(spring ? "guideSpring" : site === "stream" ? "guideStream" : site === "front" ? "guideFront" : "guideNorth", { count: species.length })}</h3>
        {ledger && (
          <div className={book.progress}>
            <p className="font-semibold">{t("collectionProgress", { discovered, total: species.length, donated, modeled })}</p>
            <p>{t("collectionDisplay")}</p>
          </div>
        )}
        <div ref={detail} className={book.detail}>
          {known(selected) ? <FishSpecimen fish={selected} record={ledger?.records?.[selected]} history /> : (
            <div data-fishing-clue aria-live="polite" aria-atomic="true"
              className={book.clue}>
              <FishSymbol size={72} strokeWidth={.75} aria-hidden />
              <strong className="text-sm">{t("clueNumber", { number: species.indexOf(selected) + 1 })}</strong>
              <p>{t(`habitat_${habitat}`)} · {food}</p>
              <p>{activity}</p>
              <p className={book.tip}>{t(selected === "bellTrout" ? "pondClue" : "foodTip")}</p>
            </div>
          )}
          {known(selected) && (
            <div className={book.facts}>
              <span>{t.rich("fishPrice", { money: () => <NoteAmount amount={FISH[selected].price} /> })}</span>
              <span>{activity}</span>
              <span>{food}</span>
              <span>{chance > 0 ? t("catchChance", {
                chance: format.number(chance, { style: "percent", maximumFractionDigits: 2 }),
              }) : t("notAvailableNow")}</span>
              <span>{t("grade", { grade: fishGrade(selected) })}</span>
              <span>{t("reelRange", { min: (reelRange(selected).windowMin + (ledger?.upgraded ? 800 : 0)) / 1000,
                max: (reelRange(selected).windowMax + (ledger?.upgraded ? 800 : 0)) / 1000 })}</span>
              {ledger && <span>{t("caughtTotal", { count: ledger.discovered[selected] ?? 0 })}</span>}
            </div>
          )}
          {known(selected) && <p className={book.notes}>{t(`fieldNotes.${selected}`)}</p>}
          {ledger && known(selected) && onDonate && onModel && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <button type="button" disabled={busy || count < 1 || ledger.donated.includes(selected)}
                className={journal.secondary}
                onClick={() => onDonate(selected)}>{t(ledger.donated.includes(selected) ? "donatedFish" : "donateFish")}</button>
              <button type="button" disabled={busy || count < 3 || ledger.models.includes(selected)}
                className={journal.secondary}
                onClick={() => onModel(selected)}>{t(ledger.models.includes(selected) ? "modeledFish" : "makeFishModel")}</button>
            </div>
          )}
        </div>
        <ul className={book.index}>
          {species.map((id, index) => (
            <li key={id}>
              <button
                type="button"
                aria-pressed={selected === id}
                aria-label={known(id) ? undefined : t("clueNumber", { number: index + 1 })}
                onClick={(event) => {
                  setSelected(id);
                  // Tapping a species below the fold brings its specimen back into view.
                  if (detail.current) {
                    detail.current.scrollTop = 0;
                    if (event.detail) detail.current.scrollIntoView({ block: "nearest" });
                  }
                }}
                className={book.fish}
              >
                {known(id) ? <FishPlate fish={id} className="block h-8 w-full" /> : <span aria-hidden className="grid h-8 place-items-center text-base">?</span>}
                <span className="text-balance break-keep">{known(id) ? t(id) : `#${index + 1}`}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
