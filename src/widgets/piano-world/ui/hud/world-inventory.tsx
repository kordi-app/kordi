"use client";

import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Backpack, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { HarborInventory } from "../harbor-inventory";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { FieldNotebookContent } from "./field-notebook-content";
import { InventoryWallet } from "./note-balance";
import { hasNoteWallet } from "../../lib/neon-fishing";
import { FishBasket } from "./fish-basket";
import { HUD_FOCUS } from "./surface";
import field from "./field-notebook.module.css";

function StarterRod() {
  const t = useTranslations("character");
  return (
    <section className="col-span-2 row-start-2 mb-2 flex items-center gap-2.5 rounded-xl border border-[#bacaab] bg-[#f4f0da] px-2 py-1.5 min-[540px]:col-span-1 min-[540px]:col-start-2 min-[540px]:row-start-1 min-[540px]:my-1.5 min-[540px]:max-w-[19rem] min-[540px]:justify-self-end">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" className="size-9 shrink-0 rounded-lg border border-[#afc2a3] bg-[#dbe7d1]">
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
        <h2 className="text-sm leading-5 font-bold text-[#304d39]">{t("starterRod")}</h2>
        <p className="text-xs leading-4 text-[#4c5a4a]">{t("starterRodUse")}</p>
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
      <FieldNotebookContent
        data-world-inventory=""
        initialFocus={close} finalFocus={false}
        className="grid-rows-[minmax(0,1fr)]"
      >
        <Tabs.Root defaultValue="gear" className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)_auto]">
          <div className={cn(field.heading, "grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 min-[540px]:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-5")}>
            <div className="flex flex-wrap items-center gap-x-3 py-0.5">
              <div className="py-1.5">
                <span className={field.kicker} aria-hidden>{t("inventoryNotebook")}</span>
                <DialogTitle className="mt-0.5 text-[1.35rem] leading-6 font-extrabold tracking-tight">{t("inventory")}</DialogTitle>
              </div>
              <Tabs.List aria-label={t("inventory")} className={field.tabs}>
                <Tabs.Tab value="gear" className={field.tab}>{t("inventoryGear")}</Tabs.Tab>
                <Tabs.Tab value="fish" className={field.tab}>{t("inventoryFish")}</Tabs.Tab>
              </Tabs.List>
            </div>
            <StarterRod />
            <DialogClose ref={close} render={<Button variant="ghost" size="icon" aria-label={closeLabel} className={cn(field.close, "col-start-2 row-start-1 min-[540px]:col-start-3")} />}>
              <X aria-hidden />
            </DialogClose>
          </div>
          <Tabs.Panel value="gear" className={field.tabPanel}>
            <HarborInventory owner={owner} guest={guest} />
          </Tabs.Panel>
          <Tabs.Panel value="fish" className={field.tabPanel}>
            <FishBasket owner={owner} />
          </Tabs.Panel>
          {hasNoteWallet(owner) ? <InventoryWallet owner={owner} /> : null}
        </Tabs.Root>
      </FieldNotebookContent>
    </Dialog>
  );
}
