"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { SPECIES } from "../../lib/neon-fishing";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import { FishPlate } from "../neon-fishing/specimen-view";
import { FishingFoodSelect } from "../neon-fishing/food-select";
import { isObservation } from "../../lib/fishing-encounter";
import field from "./field-notebook.module.css";

/** Fish stacks share the same bag grid as the player's other possessions. */
export function FishStacks({ owner }: { owner: string }) {
  const t = useTranslations("neonFishing");
  const snapshot = useHarborLedger(owner);
  if (!snapshot) return <li role="status">{t("loading")}</li>;
  if (!snapshot.ledger) return <li className="col-span-full flex items-center gap-2">
    <span role="alert">{t("error")}</span>
    <Button size="sm" variant="outline" onClick={() => void fishingTransaction(owner).catch(() => {})}>{t("retry")}</Button>
  </li>;
  const { basket } = snapshot.ledger;
  return <><li className="col-span-full"><FishingFoodSelect owner={owner} food={snapshot.ledger.food} /></li>{SPECIES.filter(id => basket[id] > 0).map(id => <li key={id} className={field.fishStack}>
    <div className={field.basketSlot}>
      <FishPlate fish={id} className="absolute inset-1.5 block" />
      <span className={field.basketCount}>
        <span aria-hidden>×{basket[id]}</span><span className="sr-only">{t("basketCount", { count: basket[id] })}</span>
      </span>
    </div>
    <span title={t(id)}>{isObservation(id) ? t("recordName", { fish: t(id) }) : t(id)}</span>
  </li>)}</>;
}
