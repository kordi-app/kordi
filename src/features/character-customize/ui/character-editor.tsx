"use client";

import { useState, type ReactNode } from "react";
import { Check, Crown, Gem, PawPrint, Shirt } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ACCESSORY_IDS, HAT_IDS, PET_IDS,
  equippedHeadwear, tailorSlot, type TailorItemId, type TailorLook, type TailorSlot,
  isRewardAccessory, isRewardHat, type Appearance, type RewardId,
} from "@/entities/character";
import { Skeleton } from "@/shared/ui/skeleton";
import { useMemberAppearance } from "../lib/use-member-appearance";
import { CharacterPreview } from "./character-preview";
import { StarterRodSlot } from "./starter-rod-slot";
import styles from "./wardrobe.module.css";

const EQUIPPED_SLOTS = ["garment", "hat", "accessory", "pet", "rod"] as const;
const SLOTS = EQUIPPED_SLOTS.filter((category) => category !== "rod");
type Slot = typeof SLOTS[number];
const ICONS = { garment: Shirt, hat: Crown, accessory: Gem, pet: PawPrint };
/** Empty cells preserve the positions baked into the wardrobe atlas. */
const ART = [
  "crown", "star-crown", "flame-crown", "tide-crown", "chrono-crown", "maestro-crown", "ribbon", "beret", "headphones", "flower", null,
  null, null, null, "scarf", "bowtie", "glasses", "gold-necklace", "moon-whale",
];

function ItemArt({ slot, item, tailored }: { slot: Slot; item: string | null; tailored?: boolean }) {
  if (item && tailored) return <span aria-hidden className={styles.tailoredArt} style={{ backgroundImage: `url(/world/tailor/${item}.webp)` }} />;
  if (!item) {
    const Icon = ICONS[slot];
    return <Icon aria-hidden className={styles.ghost} />;
  }
  if (item === "musicbox-brooch") {
    return <span aria-hidden className={styles.art} style={{ background: "url('/kordi/musicbox-brooch.webp') center / contain no-repeat" }} />;
  }
  const index = ART.indexOf(item);
  if (index < 0) return null;
  return <span aria-hidden className={styles.art} style={{ backgroundPosition: `${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 100 / 3}%` }} />;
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

export type InventoryView = "equipment" | "outfits" | "items";

function Bag({ children, appearance, unlocked, onEquip, wardrobe, view, pending = false, failed = false, loadFailed = false }: Omit<InventoryData, "appearance"> & {
  appearance?: Appearance;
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
          <CharacterPreview appearance={appearance} tailoring={wardrobe?.look} />
          {view === "equipment" && loadFailed && <p role="alert">{t("loadFailed")}</p>}
          <section className={styles.equipment} aria-label={t("equipment")}>
            <h2>{t("equipment")}</h2>
            <div className={styles.slots}>
              {EQUIPPED_SLOTS.map((category) => {
                if (category === "rod") return <StarterRodSlot key={category} />;
                const id = worn(category);
                const name = id ? label(category, id) : t("emptySlot");
                return <button key={category} type="button" className={styles.slot} disabled={!id || !appearance || pending || saving}
                  onClick={() => id && equip(category, id)}
                  aria-label={`${t(`sections.${category}`)} · ${name}${id ? " · " + t("unequip") : ""}`} title={name}>
                  <span className={styles.socket} data-empty={!id}><ItemArt slot={category} tailored={Boolean(id && isTailored(id))} item={id} /></span>
                  <span>{t(`sections.${category}`)}</span>
                </button>;
              })}
            </div>
          </section>
        </div>}
        {view !== "equipment" && <section aria-label={t("bag")} aria-busy={!appearance && !loadFailed}>
          {!view && <h2 className="mb-3 font-bold">{t("bag")}</h2>}
          {loadFailed ? <p role="alert">{t("loadFailed")}</p> : !appearance ? <Skeleton className={styles.loadingTile} /> :
            <ul className={view ? styles.bagGrid : styles.itemGrid}>
              {children}
              {SLOTS.filter(category => view !== "outfits" || category !== "pet").flatMap(category =>
                items[category].map(item => {
                  const selected = worn(category) === item;
                  const name = label(category, item);
                  return <li key={item}><button type="button" className={styles.itemButton} aria-pressed={selected}
                    title={name} aria-label={`${name} · ${t(selected ? "unequip" : "equip")}`} disabled={pending || saving}
                    onClick={() => equip(category, item)}>
                    <span className={styles.itemIcon}><ItemArt slot={category} item={item} tailored={isTailored(item)} />
                      {selected && <span className={styles.wornMark}><Check aria-hidden size={12} /></span>}
                    </span>
                    <span>{name}</span>
                  </button></li>;
                }))}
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
  return <Bag view={view} wardrobe={wardrobe} appearance={data?.appearance} unlocked={data?.unlocked ?? []} onEquip={mutation.mutateAsync}
    pending={mutation.isPending} failed={mutation.isError} loadFailed={!data && isError}>{children}</Bag>;
}

export function CharacterInventory({ guest, wardrobe, view, children }: { guest?: InventoryData; wardrobe?: TailorBag; view?: InventoryView; children?: ReactNode } = {}) {
  return guest ? <Bag {...guest} view={view} wardrobe={wardrobe}>{children}</Bag> : <MemberInventory view={view} wardrobe={wardrobe}>{children}</MemberInventory>;
}

export { CharacterInventory as CharacterEditor };
