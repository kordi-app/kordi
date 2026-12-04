"use client";

import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Backpack, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { HarborInventory } from "../harbor-inventory";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { HUD_FOCUS } from "./surface";

function StarterRod() {
  const t = useTranslations("character");
  return (
    <section className="col-span-2 row-start-2 flex items-center gap-2.5 border-t border-[#595d75] py-2 min-[540px]:col-span-1 min-[540px]:col-start-2 min-[540px]:row-start-1 min-[540px]:justify-self-end min-[540px]:border-0 min-[540px]:py-1">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" className="size-9 shrink-0 rounded-sm border border-[#626982] bg-[#333b54]">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 39 22 22 Q30 12 40 8" stroke="#172134" strokeWidth="4.6" />
          <path d="m13 34 9-12q8-10 18-14" stroke="#efcd92" strokeWidth="2.4" />
          <path d="m8 39 7-9" stroke="#c78750" strokeWidth="4.2" />
          <path d="m13 33 3-4" stroke="#ffdfa3" strokeWidth="3.5" />
          <path d="M37 10q-1 8-3.4 15" stroke="#b9dadc" strokeWidth="1.1" />
          <path d="m17.5 29.5 2.3 2.6" stroke="#adbbcd" strokeWidth="1.6" />
          <circle cx="19.5" cy="31.5" r="3" stroke="#1c293a" strokeWidth="1.8" fill="#9dbac4" />
          <circle cx="19.5" cy="31.5" r="1" fill="#3d5969" />
          <path d="m33.8 23.5-.6 2.8m-.9 4.1-.4 2.3" stroke="#e5d7b2" strokeWidth="1.1" />
        </g>
        <g transform="rotate(13 33 28)">
          <ellipse cx="33" cy="28" rx="2.5" ry="3.5" fill="#f1ead6" />
          <path d="M30.5 28a2.5 3.5 0 0 1 5 0Z" fill="#ef866f" />
        </g>
      </svg>
      <div>
        <h2 className="text-sm leading-5 font-bold text-[#fff1cf]">{t("starterRod")}</h2>
        <p className="mt-0.5 text-xs leading-4 text-[#d0d4df]">{t("starterRodUse")}</p>
      </div>
    </section>
  );
}

export function WorldInventory({ owner, open, onOpenChange, returnFocus, disabled, guest, closeLabel }: {
  owner: string;
  open: boolean;
  onOpenChange: (open: boolean, keyboardTrigger?: HTMLElement | null) => void;
  returnFocus: RefObject<HTMLElement | null>;
  disabled: boolean;
  guest?: NonNullable<ComponentProps<typeof HarborInventory>>["guest"];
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
        <div className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 border-b border-[#706981] bg-linear-to-r from-[#35354f] to-[#282a42] px-4 min-[540px]:grid-cols-[auto_1fr_auto] sm:min-h-14 sm:px-5">
          <DialogTitle className="py-2.5 text-lg font-bold tracking-tight text-[#fff3d6]">{t("inventory")}</DialogTitle>
          <StarterRod />
          <DialogClose ref={close} render={<Button variant="ghost" size="icon-sm" aria-label={closeLabel} className="col-start-2 row-start-1 rounded-md border border-[#77738b] bg-[#23263c] text-[#e9e5f3] hover:bg-[#464760] hover:text-white focus-visible:ring-[#a6d5ff] min-[540px]:col-start-3" />}>
            <X aria-hidden />
          </DialogClose>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] p-2.5 sm:p-4">
          <HarborInventory owner={owner} guest={guest} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
