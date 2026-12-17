"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Backpack, BookOpen, CircleHelp, Shirt, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, DialogTrigger } from "@/shared/ui/dialog";
import { HarborInventory } from "../harbor-inventory";
import { WORLD_SHORTCUTS, type InventoryWindow } from "../hooks/use-world-controls";
import { InventoryWallet } from "./note-balance";
import { WorldFishGuide } from "./world-fish-guide";
import { WorldControlsHelp } from "./world-controls-help";
import { WorldStats, type StatProfile } from "./world-stats";
import { WorldMenuContent } from "./world-menu";
import dock from "./world-shortcuts.module.css";
import menu from "./world-menu.module.css";

type Props = {
  owner: string;
  profile: StatProfile;
  open: InventoryWindow | null;
  onOpenChange: (view: InventoryWindow | null, keyboardTrigger?: HTMLElement | null) => void;
  returnFocus: RefObject<HTMLElement | null>;
  disabled: boolean;
  guest?: NonNullable<ComponentProps<typeof HarborInventory>>["guest"];
  closeLabel: string;
};

const icons = { help: CircleHelp, inventory: Backpack, equipment: Shirt, stats: UserRound, guide: BookOpen };

function InventoryDialog({ item, owner, profile, open, onOpenChange, disabled, guest, closeLabel }: Props & { item: (typeof WORLD_SHORTCUTS)[number] }) {
  const { kind, key: shortcut } = item;
  const t = useTranslations("home.world");
  const character = useTranslations("character");
  const trigger = useRef<HTMLButtonElement>(null);
  const equipment = kind === "equipment";
  const title = t(item.title);
  const Icon = icons[kind];
  return <Dialog open={open === kind} onOpenChange={(next, { event }) => {
    const keyboard = event instanceof KeyboardEvent || (event instanceof MouseEvent && event.detail === 0);
    onOpenChange(next ? kind : null, next && keyboard ? trigger.current : null);
  }}>
    <DialogTrigger {...secondaryTouchButton} ref={trigger} disabled={disabled} aria-label={title} aria-keyshortcuts={shortcut}
      title={`${title} (${shortcut})`} className={dock.button}>
      <kbd aria-hidden="true">{shortcut}</kbd>{title}
    </DialogTrigger>
    <WorldMenuContent data-world-inventory={kind} icon={Icon} title={title} closeLabel={closeLabel} finalFocus={false}
      headingExtra={kind === "stats" ? <InventoryWallet owner={owner} /> : kind === "inventory" && <>
        <h2 className={menu.subtitle}>{character("bag")}</h2>
        <InventoryWallet owner={owner} />
      </>}>
      {kind === "help" && <WorldControlsHelp closeLabel={closeLabel} />}
      {kind === "stats" && open === kind && <WorldStats owner={owner} profile={profile} />}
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
    </WorldMenuContent>
  </Dialog>;
}

export function WorldInventory(props: Props) {
  const wasOpen = useRef(props.open);
  useLayoutEffect(() => {
    if (wasOpen.current && !props.open) props.returnFocus.current?.focus({ preventScroll: true });
    wasOpen.current = props.open;
  }, [props.open, props.returnFocus]);
  return <div className={dock.bar} data-inventory-shortcuts="">
    {WORLD_SHORTCUTS.map(item => <InventoryDialog key={item.kind} item={item} {...props} />)}
  </div>;
}
