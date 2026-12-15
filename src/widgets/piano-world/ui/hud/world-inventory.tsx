"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Backpack, BookOpen, Shirt, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { cn } from "@/shared/lib/utils";
import { hasNoteWallet } from "../../lib/neon-fishing";
import { HarborInventory } from "../harbor-inventory";
import { WORLD_SHORTCUTS, type InventoryWindow } from "../hooks/use-world-controls";
import { FieldNotebookContent } from "./field-notebook-content";
import { InventoryWallet } from "./note-balance";
import { WorldFishGuide } from "./world-fish-guide";
import { ShortcutIcon } from "./shortcut-icon";
import dock from "./world-shortcuts.module.css";
import field from "./field-notebook.module.css";

type Props = {
  owner: string;
  open: InventoryWindow | null;
  onOpenChange: (view: InventoryWindow | null, keyboardTrigger?: HTMLElement | null) => void;
  returnFocus: RefObject<HTMLElement | null>;
  disabled: boolean;
  guest?: NonNullable<ComponentProps<typeof HarborInventory>>["guest"];
  closeLabel: string;
};

const windows = {
  inventory: { title: "inventory", Icon: Backpack },
  equipment: { title: "equipmentWindow", Icon: Shirt },
  guide: { title: "guide", Icon: BookOpen },
} as const;

function InventoryDialog({ kind, shortcut, owner, open, onOpenChange, disabled, guest, closeLabel }: Props & { kind: InventoryWindow; shortcut: string }) {
  const t = useTranslations("home.world");
  const character = useTranslations("character");
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const equipment = kind === "equipment";
  const title = t(windows[kind].title);
  const { Icon } = windows[kind];
  return <Dialog open={open === kind} onOpenChange={(next, { event }) => {
    const keyboard = event instanceof KeyboardEvent || (event instanceof MouseEvent && event.detail === 0);
    onOpenChange(next ? kind : null, next && keyboard ? trigger.current : null);
  }}>
    <DialogTrigger {...secondaryTouchButton} ref={trigger} disabled={disabled} aria-label={title} aria-keyshortcuts={shortcut}
      title={`${title} (${shortcut})`} className={dock.button}>
      <ShortcutIcon kind={kind} />
      <span className={dock.label}><kbd>{shortcut}</kbd>{title}</span>
    </DialogTrigger>
    <FieldNotebookContent data-world-inventory="" initialFocus={close} finalFocus={false} className={cn("grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-[min(39rem,94vw)]", equipment ? "h-[min(32rem,92dvh)]" : "h-[min(44rem,95dvh)]")}>
      <header className={field.inventoryHeading}>
        <DialogTitle className={field.inventoryTitle}><Icon size={21} aria-hidden />{title}</DialogTitle>
        <DialogClose ref={close} render={<Button variant="ghost" size="icon" aria-label={closeLabel} className={field.close} />}><X aria-hidden /></DialogClose>
      </header>
      {kind === "guide" && <WorldFishGuide owner={owner} />}
      {equipment && <div className={field.tabPanel}><HarborInventory owner={owner} guest={guest} view="equipment" /></div>}
      {kind === "inventory" &&
        <Tabs.Root defaultValue="outfits" className={field.itemBag}>
          <div className={field.bagToolbar}>
            <h2>{character("bag")}</h2>
            <Tabs.List aria-label={character("category")} className={field.tabs}>
              <Tabs.Tab value="outfits" className={field.tab}>{t("inventoryOutfits")}</Tabs.Tab>
              <Tabs.Tab value="items" className={field.tab}>{t("inventoryItems")}</Tabs.Tab>
            </Tabs.List>
          </div>
          <Tabs.Panel value="outfits" className={field.tabPanel}><HarborInventory owner={owner} guest={guest} view="outfits" /></Tabs.Panel>
          <Tabs.Panel value="items" className={field.tabPanel}>
            <HarborInventory owner={owner} guest={guest} view="items" />
          </Tabs.Panel>
        </Tabs.Root>}
      {kind === "inventory" && hasNoteWallet(owner) && <InventoryWallet owner={owner} />}
    </FieldNotebookContent>
  </Dialog>;
}

export function WorldInventory(props: Props) {
  const wasOpen = useRef(props.open);
  useLayoutEffect(() => {
    if (wasOpen.current && !props.open) props.returnFocus.current?.focus({ preventScroll: true });
    wasOpen.current = props.open;
  }, [props.open, props.returnFocus]);
  return <div className={dock.bar}>
    {WORLD_SHORTCUTS.map(({ kind, key }) => <InventoryDialog key={kind} kind={kind} shortcut={key} {...props} />)}
  </div>;
}
