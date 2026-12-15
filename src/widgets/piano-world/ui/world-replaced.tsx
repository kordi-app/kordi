"use client";

import { MonitorSmartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";

export function WorldReplaced({ onRejoin }: { onRejoin: () => void }) {
  const t = useTranslations("home.world");
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 overflow-auto bg-muted/40 p-6 text-center">
      <MonitorSmartphone aria-hidden className="size-8 text-muted-foreground" />
      <div role="status" className="space-y-2 break-keep">
        <h2 className="text-headline-md">{t("worldReplaced")}</h2>
        <p className="text-sm text-muted-foreground">{t("worldReplacedHint")}</p>
      </div>
      <Button size="lg" onClick={onRejoin}>{t("worldRejoin")}</Button>
    </div>
  );
}
