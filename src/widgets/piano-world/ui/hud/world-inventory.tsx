"use client";

import { useRef, type ComponentProps } from "react";
import { Backpack, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { CharacterInventory } from "@/features/character-customize";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { HUD_FOCUS } from "./surface";

export function WorldInventory({ open, onOpenChange, disabled, guest, closeLabel }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled: boolean;
  guest?: NonNullable<ComponentProps<typeof CharacterInventory>>["guest"];
  closeLabel: string;
}) {
  const t = useTranslations("home.world");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        ref={trigger} disabled={disabled}
        aria-label={t("inventory")} aria-keyshortcuts="I" title={`${t("inventory")} (I)`}
        className={cn(HUD_FOCUS, "flex size-10 items-center justify-center rounded-card text-foreground hover:bg-muted hud-compact:size-8")}
      >
        <Backpack aria-hidden size={20} />
      </DialogTrigger>
      <DialogContent
        showCloseButton={false} initialFocus={close} finalFocus={trigger}
        backdropClassName="bg-black/45 supports-backdrop-filter:backdrop-blur-[2px]"
        className="grid max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 sm:max-w-[min(56rem,94vw)] sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <DialogTitle>{t("inventory")}</DialogTitle>
          <DialogClose ref={close} render={<Button variant="ghost" size="icon-sm" aria-label={closeLabel} />}>
            <X aria-hidden />
          </DialogClose>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          <CharacterInventory guest={guest} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
