"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { SPECIES, type FishingLedger } from "../lib/neon-fishing";
import { CharacterInventory } from "@/features/character-customize";
import { fishingTransaction, previousDeviceLedger } from "../lib/neon-fishing-store";
import { useHarborLedger } from "./hooks/use-harbor-ledger";

function DeviceHistory({ owner }: { owner: string }) {
  const t = useTranslations("tailor");
  const fish = useTranslations("neonFishing");
  const [record, setRecord] = useState<FishingLedger | null>(null);
  useEffect(() => {
    let active = true;
    previousDeviceLedger(owner).then((data) => { if (active) setRecord(data); }).catch(() => {});
    return () => { active = false; };
  }, [owner]);
  if (!record) return null;
  const entries = [
    t("balance", { count: record.coins }),
    ...SPECIES.filter((id) => record.basket[id] > 0).map((id) => `${fish(id)} × ${record.basket[id]}`),
    ...record.wardrobe.owned.map((id) => t(`items.${id}.name`)),
    ...(record.upgraded ? [fish("reelName")] : []),
  ];
  return <details className="mt-3 rounded-md border border-stone-400 bg-stone-100 px-3 py-2 text-sm text-stone-800">
    <summary className="cursor-pointer font-semibold">{t("deviceHistory")}</summary>
    <p className="my-1.5">{t("deviceHistoryHelp")}</p><p>{entries.join(" · ")}</p>
  </details>;
}

export function HarborInventory({ owner, guest }: { owner: string; guest?: NonNullable<ComponentProps<typeof CharacterInventory>>["guest"] }) {
  const ledger = useHarborLedger(owner)?.ledger;
  const wardrobe = ledger?.wardrobe;
  return <><CharacterInventory guest={guest} wardrobe={wardrobe && {
    ...wardrobe,
    wear: (item) => fishingTransaction(owner, { type: "wearFashion", item }),
    remove: (slot) => fishingTransaction(owner, { type: "removeFashion", slot }),
  }} />{owner.startsWith("member:") && ledger && !ledger.deviceOnly && <DeviceHistory key={owner} owner={owner} />}</>;
}
