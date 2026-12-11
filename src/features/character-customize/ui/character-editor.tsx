"use client";

import { useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleDashed, Crown, Gem, Palette, PawPrint, Shirt, Smile } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ACCESSORY_IDS, BODY_COLORS, BODY_IDS, FACE_IDS, HAT_IDS, PET_IDS, KordiFaceSample, characterQueries,
  equippedHeadwear, tailorSlot, type TailorItemId, type TailorLook, type TailorSlot,
  isRewardAccessory, isRewardHat, type Appearance, type BodyColor, type FaceId, type MyCharacter, type RewardId,
} from "@/entities/character";
import { Skeleton } from "@/shared/ui/skeleton";
import { updateCharacter } from "../api/update-character";
import { CharacterPreview } from "./character-preview";
import { StarterRodSlot } from "./starter-rod-slot";
import styles from "./wardrobe.module.css";

const EQUIPPED_SLOTS = ["garment", "hat", "accessory", "pet", "rod", "body", "face"] as const;
const SLOTS = EQUIPPED_SLOTS.filter((category) => category !== "rod");
type Slot = typeof SLOTS[number];
const ICONS = { garment: Shirt, body: Palette, hat: Crown, face: Smile, accessory: Gem, pet: PawPrint };
/** Keep the original atlas coordinates for accessories. Faces are rendered from the live design. */
const ART = [
  "crown", "star-crown", "flame-crown", "ribbon", "beret", "headphones", "flower", null,
  null, null, null, "scarf", "bowtie", "glasses", "gold-necklace", "moon-whale",
];

function ItemArt({ slot, item, tailored, body }: { slot: Slot; item: string | null; tailored?: boolean; body?: BodyColor }) {
  if (item && tailored) return <span aria-hidden className={styles.tailoredArt} style={{ backgroundImage: `url(/world/tailor/${item}.webp)` }} />;
  if (!item) {
    const Icon = ICONS[slot];
    return <Icon aria-hidden className={styles.ghost} />;
  }
  if (slot === "body") {
    return <span aria-hidden className={styles.swatch} style={{ "--swatch": BODY_COLORS[item as BodyColor] } as CSSProperties} />;
  }
  if (slot === "face") return <KordiFaceSample face={item as FaceId} body={body} className={styles.faceArt} />;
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

function Bag({ appearance, unlocked, onEquip, wardrobe, pending = false, failed = false, loadFailed = false }: Omit<InventoryData, "appearance"> & {
  appearance?: Appearance;
  wardrobe?: TailorBag;
  pending?: boolean;
  failed?: boolean;
  loadFailed?: boolean;
}) {
  const t = useTranslations("character");
  const shop = useTranslations("tailor");
  const [saving, setSaving] = useState(false);
  const [slot, setSlot] = useState<Slot>("hat");
  const [announcement, announce] = useState("");
  const items: Record<Slot, readonly string[]> = {
    garment: [], body: BODY_IDS, face: FACE_IDS,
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
  const required = slot === "body" || slot === "face";
  const label = (category: Slot, id: string) => isTailored(id) ? shop(`items.${id}.name`) : t(`${category}.${id}` as Parameters<typeof t>[0]);
  async function equip(item: string) {
    if (!appearance || saving || pending) return;
    const selected = worn(slot) === item;
    if (selected && required) return;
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
    <div className={styles.inventory}>
      <div className={styles.layout}>
        <div className={styles.loadout}>
          <CharacterPreview appearance={appearance} tailoring={wardrobe?.look} />
          <section className={styles.equipment} aria-label={t("equipment")}>
            <h2><Shirt aria-hidden />{t("equipment")}</h2>
            <div className={styles.slots}>
              {EQUIPPED_SLOTS.map((category) => {
                if (category === "rod") return <StarterRodSlot key={category} />;
                const id = worn(category);
                const name = id ? label(category, id) : t("emptySlot");
                return <button key={category} type="button" className={styles.slot} disabled={!appearance} onClick={() => setSlot(category)}
                  aria-label={`${t(`sections.${category}`)} · ${name}`} title={name}>
                  <span className={styles.socket} data-empty={!id}><ItemArt slot={category} tailored={Boolean(id && isTailored(id))} item={id} body={appearance?.body} /></span>
                  <span>{t(`sections.${category}`)}</span>
                </button>;
              })}
            </div>
          </section>
        </div>

        <section className={styles.bag}>
          <header className={styles.bagHeader}>
            <h2>{t("bag")}</h2>
          </header>
          <div className={styles.categories} role="group" aria-label={t("category")}>
            {SLOTS.map((category) => {
              const Icon = ICONS[category];
              return <button type="button" key={category} disabled={!appearance} onClick={() => setSlot(category)} aria-pressed={category === slot}>
                <Icon aria-hidden /><span>{t(`sections.${category}`)}</span>
              </button>;
            })}
          </div>
          <div key={slot} className={styles.contents} role="region" aria-label={t(`sections.${slot}`)} tabIndex={0} aria-busy={pending || (!appearance && !loadFailed)}>
            <div className={styles.shelfHeading}><h3>{t(`sections.${slot}`)}</h3><span>{appearance ? t("ownedCount", { count: items[slot].length }) : null}</span></div>
            {loadFailed ? <p role="alert">{t("loadFailed")}</p> : !appearance ? (
              <div className={styles.tiles} aria-label={t("bag")}>
                {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className={styles.loadingTile} />)}
              </div>
            ) : items[slot].length ? <div className={styles.tiles}>
              {items[slot].map((item) => {
                const selected = worn(slot) === item;
                const action = selected ? required ? t("equipped") : t("unequip") : t("equip");
                return <button key={item} type="button" className={styles.tile} aria-pressed={selected}
                  aria-label={`${label(slot, item)} · ${action}`} disabled={pending || saving}
                  aria-disabled={pending || (required && selected)} onClick={() => equip(item)}>
                  <span className={styles.itemStage}>
                    <ItemArt slot={slot} tailored={isTailored(item)} item={item} body={appearance.body} />
                    {selected ? <span className={styles.check} aria-label={t("equipped")}><Check aria-hidden /></span> : null}
                  </span>
                  <span className={styles.itemName}>{label(slot, item)}</span>
                  <span className={styles.action}>{action}</span>
                </button>;
              })}
            </div> : slot === "pet" ? <div className={styles.empty}><CircleDashed aria-hidden /><span>{t("emptyPet")}</span></div> : null}
          </div>
          <p className={failed ? styles.error : "sr-only"} role="status">{failed ? t("saveFailed") : pending ? t("saving") : announcement}</p>
        </section>
      </div>
    </div>
  );
}

function MemberInventory({ wardrobe }: { wardrobe?: TailorBag }) {
  const client = useQueryClient();
  const query = characterQueries.me();
  const { data, isError } = useQuery(query);
  const mutation = useMutation({
    mutationFn: updateCharacter,
    onMutate: async (appearance) => {
      await client.cancelQueries({ queryKey: query.queryKey });
      const previous = client.getQueryData<MyCharacter>(query.queryKey);
      if (previous) client.setQueryData(query.queryKey, { ...previous, appearance });
      return previous;
    },
    onSuccess: (next) => client.setQueryData(query.queryKey, next),
    onError: (_error, _appearance, previous) => {
      if (previous) client.setQueryData(query.queryKey, previous);
      return client.invalidateQueries({ queryKey: query.queryKey });
    },
  });
  return <Bag wardrobe={wardrobe} appearance={data?.appearance} unlocked={data?.unlocked ?? []} onEquip={mutation.mutateAsync}
    pending={mutation.isPending} failed={mutation.isError} loadFailed={!data && isError} />;
}

export function CharacterInventory({ guest, wardrobe }: { guest?: InventoryData; wardrobe?: TailorBag } = {}) {
  return guest ? <Bag {...guest} wardrobe={wardrobe} /> : <MemberInventory wardrobe={wardrobe} />;
}

export { CharacterInventory as CharacterEditor };
