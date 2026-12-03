"use client";

import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Backpack, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { CharacterInventory } from "@/features/character-customize";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { HUD_FOCUS } from "./surface";

export function WorldInventory({ open, onOpenChange, returnFocus, disabled, guest, closeLabel }: {
  open: boolean;
  onOpenChange: (open: boolean, keyboardTrigger?: HTMLElement | null) => void;
  returnFocus: RefObject<HTMLElement | null>;
  disabled: boolean;
  guest?: NonNullable<ComponentProps<typeof CharacterInventory>>["guest"];
  closeLabel: string;
}) {
  const t = useTranslations("home.world");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    // Resume input as soon as the dialog closes, even during its exit transition.
    if (wasOpen.current && !open) returnFocus.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open, returnFocus]);
  return (
    <Dialog open={open} onOpenChange={(next, { event }) => {
      // Native keyboard and assistive-technology button activations emit a click with detail 0.
      const keyboard = event instanceof KeyboardEvent || (event instanceof MouseEvent && event.detail === 0);
      onOpenChange(next, next && keyboard ? trigger.current : null);
    }}>
      <DialogTrigger
        ref={trigger} disabled={disabled}
        aria-label={t("inventory")} aria-keyshortcuts="I" title={`${t("inventory")} (I)`}
        className={cn(HUD_FOCUS, "flex size-10 items-center justify-center rounded-card text-foreground hover:bg-muted hud-compact:size-8")}
      >
        <Backpack aria-hidden size={20} />
      </DialogTrigger>
      <DialogContent
        data-world-inventory=""
        showCloseButton={false} initialFocus={close} finalFocus={returnFocus}
        backdropClassName="bg-[#080a18]/65 supports-backdrop-filter:backdrop-blur-[2px]"
        className="grid max-h-[92dvh] max-w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-xl border border-[#77748a] bg-[#1d2034] p-0 text-[#f6f0e6] shadow-[0_16px_56px_#07081299] ring-1 ring-[#111425] sm:max-w-[min(54rem,94vw)]"
      >
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-[#706981] bg-linear-to-r from-[#35354f] to-[#282a42] px-4 sm:min-h-14 sm:px-5">
          <DialogTitle className="text-lg font-bold tracking-tight text-[#fff3d6]">{t("inventory")}</DialogTitle>
          <DialogClose ref={close} render={<Button variant="ghost" size="icon-sm" aria-label={closeLabel} className="rounded-md border border-[#77738b] bg-[#23263c] text-[#e9e5f3] hover:bg-[#464760] hover:text-white focus-visible:ring-[#a6d5ff]" />}>
            <X aria-hidden />
          </DialogClose>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] p-2.5 sm:p-4">
          <CharacterInventory guest={guest} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
