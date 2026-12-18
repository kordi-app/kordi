"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { POTIONS, SPECIES } from "../../lib/neon-fishing";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import { PotionArt } from "../yeoul/potion-art";
import { FishPlate } from "../neon-fishing/specimen-view";
import { FishingFoodSelect } from "../neon-fishing/food-select";
import menu from "./world-menu.module.css";

/** Fish stacks share the same bag grid as the player's other possessions. */
export function FishStacks({ owner }: { owner: string }) {
  const t = useTranslations("neonFishing");
  const shop = useTranslations("home.world.villageShop");
  const snapshot = useHarborLedger(owner);
  if (!snapshot) return <li role="status">{t("loading")}</li>;
  if (!snapshot.ledger) return <li className="col-span-full flex items-center gap-2">
    <span role="alert">{t("error")}</span>
    <Button size="sm" variant="outline" onClick={() => void fishingTransaction(owner).catch(() => {})}>{t("retry")}</Button>
  </li>;
  const { basket, potions } = snapshot.ledger;
  return <>
    <li className="col-span-full"><FishingFoodSelect owner={owner} food={snapshot.ledger.food} /></li>
    {potions && (["health", "focus", "revival"] as const).map(item => (potions[item] ?? 0) > 0 && (
    <li className={menu.fishStack} key={item}
      title={item === "revival" ? shop("revivalHint") : shop("restore", { key: item === "health" ? "HP" : "FP", value: POTIONS[item].restore })}>
      <div className={menu.basketSlot}>
        <span className="absolute inset-0 grid place-items-center"><PotionArt item={item} size={42}/></span>
        <span className={menu.basketCount}>×{potions[item]}</span>
      </div>
      <span >{shop(item)}</span>
    </li>
  ))}
  {SPECIES.filter(id => basket[id] > 0).map(id => <li key={id} className={menu.fishStack}>
    <div className={menu.basketSlot}>
      <FishPlate fish={id} className="absolute inset-1.5 block" />
      <span className={menu.basketCount}>
        <span aria-hidden>×{basket[id]}</span><span className="sr-only">{t("basketCount", { count: basket[id] })}</span>
      </span>
    </div>
    <span title={t(id)}>{t(id)}</span>
  </li>)}</>;
}
