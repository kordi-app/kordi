"use client";

import { useState, type ReactNode } from "react";
import { Check, Crown, Gem, PawPrint, Shirt } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ACCESSORY_IDS, HAT_IDS, PET_IDS, starterSword, canRenderWeapon, equippedWeapon, type OwnedWeapon,
  equippedHeadwear, tailorSlot, type TailorItemId, type TailorLook, type TailorSlot,
  isRewardAccessory, isRewardHat, type Appearance, type RewardId,
} from "@/entities/character";
import { Skeleton } from "@/shared/ui/skeleton";
import { useMemberAppearance } from "../lib/use-member-appearance";
import { CharacterPreview } from "./character-preview";
import { StarterRodSlot } from "./starter-rod-slot";
import { StarterSwordArt, StarterSwordSlot } from "./starter-sword-slot";
import styles from "./wardrobe.module.css";

const EQUIPPED_SLOTS = ["garment", "hat", "accessory", "pet", "rod"] as const;
const SLOTS = EQUIPPED_SLOTS.filter((category) => category !== "rod");
type Slot = typeof SLOTS[number];
const ICONS = { garment: Shirt, hat: Crown, accessory: Gem, pet: PawPrint };

export function ItemArt({ slot, item, tailored }: { slot: Slot; item: string | null; tailored?: boolean }) {
  if (!item) {
    const Icon = ICONS[slot];
    return <Icon aria-hidden className={styles.ghost} />;
  }
  const folder = tailored ? "tailor" : "wardrobe/icons";
  return <span aria-hidden className={styles.art} style={{ backgroundImage: `url(/world/${folder}/${item}.webp)` }} />;
}

type InventoryData = {
  appearance: Appearance;
  unlocked: readonly RewardId[];
  onEquip: (appearance: Appearance) => void | Promise<unknown>;
};

interface TailorBag {
  owned: TailorItemId[];
  look: TailorLook;
  wear: (item: TailorItemId) => Promise<unknown>;
  remove: (slot: TailorSlot) => Promise<unknown>;
}
const shopSlots = { hat: "headwear", accessory: "trinket", garment: "garment" } as const;

// The items panel receives fish, bait and consumables from the harbor. Gear has its own tabs.
const bagSlots = {
  outfits: SLOTS.filter(slot => slot !== "pet"),
  items: [],
  pets: ["pet"],
  weapons: [],
} as const satisfies Record<string, readonly Slot[]>;
export type InventoryView = "equipment" | keyof typeof bagSlots;

function BagItem({ name, equipped, children, onClick, disabled, title = name }: {
  name: string;
  equipped: boolean;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  const t = useTranslations("character");
  const content = <>
    <span className={styles.itemIcon}>{children}</span>
    <span className={styles.itemName}>{name}</span>
    {equipped && <span className={styles.wornMark}><Check aria-hidden size={12} /><span>{t("equipped")}</span></span>}
  </>;
  const tile = { className: styles.itemButton, "data-equipped": equipped || undefined, title };
  return <li>{onClick
    ? <button {...tile} type="button" aria-pressed={equipped} aria-label={`${name} · ${t(equipped ? "unequip" : "equip")}`}
        disabled={disabled} onClick={onClick}>{content}</button>
    : <div {...tile}>{content}</div>}
  </li>;
}

function Bag({ children, appearance, unlocked, weapons, onEquip, wardrobe, view, pending = false, failed = false, loadFailed = false }: Omit<InventoryData, "appearance"> & {
  appearance?: Appearance;
  weapons?: readonly OwnedWeapon[];
  view?: InventoryView;
  children?: ReactNode;
  wardrobe?: TailorBag;
  pending?: boolean;
  failed?: boolean;
  loadFailed?: boolean;
}) {
  const t = useTranslations("character");
  const shop = useTranslations("tailor");
  const [saving, setSaving] = useState(false);
  const [announcement, announce] = useState("");
  const weapon = equippedWeapon(weapons);
  const items: Record<Slot, readonly string[]> = {
    garment: [],
    hat: HAT_IDS.filter((id) => !isRewardHat(id) || unlocked.includes(id)),
    accessory: ACCESSORY_IDS.filter((id) => !isRewardAccessory(id) || unlocked.includes(id)),
    pet: PET_IDS.filter((id) => unlocked.includes(id)),
  };
  const owned = wardrobe?.owned ?? [];
  const isTailored = (item: string): item is TailorItemId => owned.some((id) => id === item);
  for (const category of ["hat", "accessory", "garment"] as const) {
    items[category] = [...items[category], ...owned.filter((id) => tailorSlot(id) === shopSlots[category])];
  }
  const worn = (category: Slot) => {
    if (category === "hat") return equippedHeadwear(appearance?.hat, wardrobe?.look);
    if (category === "garment") return wardrobe?.look.garment ?? null;
    if (category === "accessory") return wardrobe?.look.trinket ?? appearance?.accessory ?? null;
    return appearance?.[category] ?? null;
  };
  const label = (category: Slot, id: string) => isTailored(id) ? shop(`items.${id}.name`) : t(`${category}.${id}` as Parameters<typeof t>[0]);
  async function equip(slot: Slot, item: string) {
    if (!appearance || saving || pending) return;
    const selected = worn(slot) === item;
    setSaving(true);
    try {
      if (isTailored(item) && wardrobe) {
        if (selected) await wardrobe.remove(tailorSlot(item));
        else await wardrobe.wear(item);
      } else if (slot !== "garment") {
        await onEquip({ ...appearance, [slot]: selected ? null : item });
        if ((slot === "hat" || slot === "accessory") && wardrobe?.look[shopSlots[slot]]) await wardrobe.remove(shopSlots[slot]);
      }
      announce(t(selected ? "removedItem" : "equippedItem", { item: label(slot, item) }));
    } catch { announce(t("saveFailed")); }
    finally { setSaving(false); }
  }

  return (
    <div className={styles.inventory} data-view={view}>
      <div className={styles.layout}>
        {(!view || view === "equipment") && <div className={styles.loadout}>
          <CharacterPreview inWorld={view === "equipment"} appearance={appearance} tailoring={wardrobe?.look} />
          {view === "equipment" && loadFailed && <p role="alert">{t("loadFailed")}</p>}
          <section className={styles.equipment} aria-label={t("equipment")}>
            <h2>{t("equipment")}</h2>
            <div className={styles.slots}>
              {view === "equipment" && weapon && <StarterSwordSlot weapon={weapon} />}
              {EQUIPPED_SLOTS.map((category) => {
                if (category === "rod") return <StarterRodSlot key={category} showCategory={view === "equipment"} />;
                const id = worn(category);
                const name = id ? label(category, id) : t("emptySlot");
                return <button key={category} type="button" className={styles.slot} disabled={!id || !appearance || pending || saving}
                  onClick={() => id && equip(category, id)}
                  aria-label={`${t(`sections.${category}`)} · ${name}${id ? " · " + t("unequip") : ""}`} title={name}>
                  <span className={styles.socket} data-empty={!id}><ItemArt slot={category} tailored={Boolean(id && isTailored(id))} item={id} /></span>
                  <span>{t(`sections.${category}`)}</span>
                  {view === "equipment" && <strong>{name}</strong>}
                </button>;
              })}
            </div>
          </section>
        </div>}
        {view !== "equipment" && <section aria-label={t("bag")} aria-busy={!appearance && !loadFailed}>
          {!view && <h2 className="mb-3 font-bold">{t("bag")}</h2>}
          {loadFailed ? <p role="alert">{t("loadFailed")}</p> : !appearance ? <Skeleton className={styles.loadingTile} /> :
            view === "pets" && !items.pet.length ?
            <p className={styles.emptyPets}><PawPrint aria-hidden size={32} />{t("emptyPet")}</p> :
            <ul className={view ? styles.bagGrid : styles.itemGrid}>
              {children}
              {view === "weapons" && weapons?.filter(canRenderWeapon).map(item => (
                <BagItem key={item.id} name={t(item.id)} equipped={item.equipped}
                  title={`${t(item.weaponType)} · ${t("attackSpeed.label")} ${t(`attackSpeed.${item.speed}`)}`}>
                  <StarterSwordArt />
                </BagItem>
              ))}
              {(view ? bagSlots[view] : SLOTS).flatMap(category =>
                items[category].map(item => (
                  <BagItem key={item} name={label(category, item)} equipped={worn(category) === item}
                    disabled={pending || saving} onClick={() => equip(category, item)}>
                    <ItemArt slot={category} item={item} tailored={isTailored(item)} />
                  </BagItem>
                )))}
              {view && Array.from({ length: 24 }, (_, index) =>
                <li key={index} aria-hidden="true" className={styles.emptyBagSlot} />)}
            </ul>}
        </section>}
        <p className={failed ? styles.error : "sr-only"} role="status">{failed ? t("saveFailed") : pending ? t("saving") : announcement}</p>
      </div>
    </div>
  );
}

function MemberInventory({ wardrobe, view, children }: { wardrobe?: TailorBag; view?: InventoryView; children?: ReactNode }) {
  const { data, isError, mutation } = useMemberAppearance();
  return <Bag view={view} weapons={data?.weapons} wardrobe={wardrobe} appearance={data?.appearance} unlocked={data?.unlocked ?? []} onEquip={mutation.mutateAsync}
    pending={mutation.isPending} failed={mutation.isError} loadFailed={!data && isError}>{children}</Bag>;
}

export function CharacterInventory({ guest, wardrobe, view, children }: { guest?: InventoryData; wardrobe?: TailorBag; view?: InventoryView; children?: ReactNode } = {}) {
  return guest ? <Bag {...guest} weapons={[starterSword]} view={view} wardrobe={wardrobe}>{children}</Bag> : <MemberInventory view={view} wardrobe={wardrobe}>{children}</MemberInventory>;
}

export { CharacterInventory as CharacterEditor };
