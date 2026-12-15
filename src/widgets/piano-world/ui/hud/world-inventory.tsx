"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Backpack, BookOpen, Shirt, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/shared/ui/dialog";
import { hasNoteWallet } from "../../lib/neon-fishing";
import { HarborInventory } from "../harbor-inventory";
import { WORLD_SHORTCUTS, type InventoryWindow } from "../hooks/use-world-controls";
import { InventoryWallet } from "./note-balance";
import { WorldFishGuide } from "./world-fish-guide";
import dock from "./world-shortcuts.module.css";
import menu from "./world-menu.module.css";

type Props = {
  owner: string;
  moving: boolean;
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
      <kbd aria-hidden="true">{shortcut}</kbd>{title}
    </DialogTrigger>
    <DialogContent data-world-inventory={kind} initialFocus={close} finalFocus={false} showCloseButton={false}
      backdropClassName="bg-black/45 supports-backdrop-filter:backdrop-blur-none" className={menu.window}>
      <header className={menu.heading}>
        <DialogTitle className={menu.title}><Icon size={22} strokeWidth={1.5} aria-hidden />{title}</DialogTitle>
        {kind === "inventory" && <h2 className={menu.subtitle}>{character("bag")}</h2>}
        {kind === "inventory" && hasNoteWallet(owner) && <InventoryWallet owner={owner} />}
        <DialogClose ref={close} aria-label={closeLabel} className={menu.close}><X size={21} strokeWidth={1.5} aria-hidden /></DialogClose>
      </header>
      {kind === "guide" && <WorldFishGuide owner={owner} />}
      {equipment && <div className={menu.panel}><HarborInventory owner={owner} guest={guest} view="equipment" /></div>}
      {kind === "inventory" &&
        <Tabs.Root defaultValue="outfits" className={menu.pages}>
          <Tabs.List aria-label={character("category")} className={menu.tabs}>
            <Tabs.Tab value="outfits" className={menu.tab}>{t("inventoryOutfits")}</Tabs.Tab>
            <Tabs.Tab value="items" className={menu.tab}>{t("inventoryItems")}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="outfits" className={menu.panel}><HarborInventory owner={owner} guest={guest} view="outfits" /></Tabs.Panel>
          <Tabs.Panel value="items" className={menu.panel}>
            <HarborInventory owner={owner} guest={guest} view="items" />
          </Tabs.Panel>
        </Tabs.Root>}
    </DialogContent>
  </Dialog>;
}

export function WorldInventory(props: Props) {
  const wasOpen = useRef(props.open);
  useLayoutEffect(() => {
    if (wasOpen.current && !props.open) props.returnFocus.current?.focus({ preventScroll: true });
    wasOpen.current = props.open;
  }, [props.open, props.returnFocus]);
  return <div className={dock.bar} data-inventory-shortcuts={props.moving && !props.open ? "moving" : "idle"}>
    {WORLD_SHORTCUTS.map(({ kind, key }) => <InventoryDialog key={kind} kind={kind} shortcut={key} {...props} />)}
  </div>;
}
