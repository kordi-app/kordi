"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { SPECIES } from "../../lib/neon-fishing";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import { FishPlate } from "../neon-fishing/specimen-view";
import field from "./field-notebook.module.css";

export function FishBasket({ owner }: { owner: string }) {
  const t = useTranslations("neonFishing");
  const snapshot = useHarborLedger(owner);
  if (!snapshot) return <p role="status" className="p-3 text-sm text-[var(--field-muted)]">{t("loading")}</p>;
  if (!snapshot.ledger) return (
    <div className="flex flex-wrap items-center gap-3 p-3">
      <p role="alert" className="text-sm text-[var(--field-ink)]">{t("error")}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => void fishingTransaction(owner).catch(() => {})}>
        {t("retry")}
      </Button>
    </div>
  );

  const { basket } = snapshot.ledger;
  const fish = SPECIES.filter((id) => basket[id] > 0);
  const total = fish.reduce((sum, id) => sum + basket[id], 0);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-base font-bold">{t("basketTitle")}</h2>
        <p className="rounded-full bg-[var(--field-mat)] px-2.5 py-0.5 text-sm font-semibold text-[var(--field-accent)]" role="status">{t("basketTotal", { count: total })}</p>
      </div>
      {fish.length ? (
        <ul role="list" className={field.basketGrid}>
          {fish.map((id) => (
            <li key={id} className="min-w-0 text-center">
              <div className={field.basketSlot}>
                <FishPlate fish={id} className="absolute inset-1.5 block" />
                <span className={cn(field.basketCount, "absolute right-1.5 bottom-1.5 rounded-full px-2 py-0.5 text-xs font-bold")}>
                  {t("basketCount", { count: basket[id] })}
                </span>
              </div>
              <span className="mt-1.5 block text-sm leading-tight font-semibold [overflow-wrap:anywhere]">{t(id)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid min-h-28 justify-items-center content-center gap-1.5 rounded-xl border border-dashed border-[var(--field-line)] p-3 text-center">
          <p className="text-sm font-semibold">{t("empty")}</p>
          <p className="text-xs text-[var(--field-muted)]">{t("basketEmptyHint")}</p>
        </div>
      )}
    </section>
  );
}
