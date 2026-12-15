"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import { FishGuide } from "../neon-fishing/fish-guide";
import field from "./field-notebook.module.css";

const spots = [
  { id: "front", label: "guideBeachTab" },
  { id: "north", label: "guideNorthTab" },
  { id: "stream", label: "guideCreekTab" },
  { id: "spring", label: "guidePondTab" },
] as const;

export function WorldFishGuide({ owner }: { owner: string }) {
  const t = useTranslations("neonFishing");
  const snapshot = useHarborLedger(owner);
  if (!snapshot) return <p className="p-4" role="status">{t("loading")}</p>;
  const { ledger } = snapshot;
  if (!ledger) return <div className="flex items-start gap-2 p-4">
    <span role="alert">{t("error")}</span>
    <Button size="sm" variant="outline" onClick={() => void fishingTransaction(owner).catch(() => {})}>{t("retry")}</Button>
  </div>;

  return <Tabs.Root defaultValue="front" className={field.itemBag}>
    <Tabs.List className={field.guideTabs} aria-label={t("guideSpots")}>
      {spots.map(({ id, label }) => <Tabs.Tab key={id} className={field.tab} value={id}>{t(label)}</Tabs.Tab>)}
    </Tabs.List>
    {spots.map(({ id }) => <Tabs.Panel key={id} className={field.tabPanel} value={id}>
      <FishGuide site={id === "spring" ? "stream" : id} spring={id === "spring"} ledger={ledger} />
    </Tabs.Panel>)}
  </Tabs.Root>;
}
