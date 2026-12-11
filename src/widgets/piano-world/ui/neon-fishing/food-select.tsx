"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FOODS, isFishingFood, type FishingFood } from "../../lib/fishing-encounter";
import { fishingTransaction } from "../../lib/neon-fishing-store";

export function FishingFoodSelect({ owner, food, disabled }: { owner: string; food?: FishingFood; disabled?: boolean }) {
  const t = useTranslations("neonFishing");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  return <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">
    {t("foodLabel")}
    <select aria-label={t("foodLabel")} value={food ?? "basic"} disabled={disabled || saving}
      className="min-h-8 rounded-md border border-current bg-background px-2 text-foreground focus-visible:outline-2"
      onChange={async event => {
        const item = event.currentTarget.value;
        if (!isFishingFood(item)) return;
        setSaving(true);
        setFailed(false);
        try { await fishingTransaction(owner, { type: "equipFood", item }); }
        catch { setFailed(true); }
        finally { setSaving(false); }
      }}>
      {FOODS.map(item => <option key={item} value={item}>{t(`food_${item}`)}</option>)}
    </select>
    {failed ? <span role="alert">{t("error")}</span> : null}
  </label>;
}
