"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type RefObject } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Backpack, BookOpen, CircleHelp, Menu, Package, PawPrint, Shirt, Swords, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog } from "@/shared/ui/dialog";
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

const bagTabs = [
  ["outfits", "inventoryOutfits", Shirt],
  ["items", "inventoryItems", Package],
  ["pets", "inventoryPets", PawPrint],
  ["weapons", "inventoryWeapons", Swords],
] as const;

function InventoryDialog({ item, owner, profile, open, onOpenChange, guest, closeLabel }: Props & { item: (typeof WORLD_SHORTCUTS)[number] }) {
  const { kind } = item;
  const t = useTranslations("home.world");
  const character = useTranslations("character");
  const equipment = kind === "equipment";
  const title = t(item.title);
  const Icon = icons[kind];
  return <Dialog open={open === kind} onOpenChange={next => { if (!next) onOpenChange(null); }}>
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
            {bagTabs.map(([view, label, TabIcon]) => (
              <Tabs.Tab key={view} value={view} className={menu.tab}>
                <TabIcon size={17} strokeWidth={1.7} aria-hidden />
                {t(label)}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          {bagTabs.map(([view]) => (
            <Tabs.Panel key={view} value={view} className={menu.panel}>
              <HarborInventory owner={owner} guest={guest} view={view} />
            </Tabs.Panel>
          ))}
        </Tabs.Root>}
    </WorldMenuContent>
  </Dialog>;
}

export function WorldInventory(props: Props) {
  const t = useTranslations("home.world");
  const common = useTranslations("common");
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const list = useId();
  const wasOpen = useRef(props.open);
  if (expanded && (props.disabled || props.open)) setExpanded(false);

  useLayoutEffect(() => {
    if (wasOpen.current && !props.open) props.returnFocus.current?.focus({ preventScroll: true });
    wasOpen.current = props.open;
  }, [props.open, props.returnFocus]);

  useLayoutEffect(() => {
    if (!expanded) return;
    const outside = (e: Event) => {
      // The other thumb can resume steering between opening and choosing.
      if (e.target instanceof Element && e.target.closest("[data-world-stick]")) return;
      if (e.target instanceof Node && !bar.current?.contains(e.target)) setExpanded(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setExpanded(false);
      // Keep keyboard navigation on the trigger, but let Space jump after a pointer click.
      if (bar.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  return <div ref={bar} className={dock.bar} data-inventory-shortcuts="" data-hunting={props.profile.session ? "" : undefined}>
    <button {...secondaryTouchButton} ref={trigger} type="button" className={dock.button} disabled={props.disabled}
      aria-label={t("worldMenu")} aria-controls={list} aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>
      <Menu size={19} aria-hidden />{common("menu")}
    </button>
    <div id={list} role="group" aria-label={t("worldMenu")} hidden={!expanded} className={`${menu.surface} ${dock.list}`}>
      {WORLD_SHORTCUTS.map(({ kind, key, title }) => {
        const Icon = icons[kind];
        return <button key={kind} {...secondaryTouchButton} type="button" aria-keyshortcuts={key}
          onClick={e => props.onOpenChange(kind, e.detail === 0 ? trigger.current : null)}>
          <Icon size={18} strokeWidth={1.6} aria-hidden />{t(title)}<kbd aria-hidden>{key}</kbd>
        </button>;
      })}
    </div>
    {WORLD_SHORTCUTS.map(item => <InventoryDialog key={item.kind} {...props} item={item} />)}
  </div>;
}
