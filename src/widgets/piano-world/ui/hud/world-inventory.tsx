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
          <div className={cn(field.heading, "grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 sm:px-5")}>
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
            <DialogClose ref={close} render={<Button variant="ghost" size="icon" aria-label={closeLabel} className={cn(field.close, "col-start-2 row-start-1")} />}>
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
