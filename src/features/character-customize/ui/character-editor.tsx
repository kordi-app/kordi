"use client";

import { useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Backpack, Check, CircleDashed, Crown, Gem, Palette, PawPrint, Shirt, Smile } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ACCESSORY_IDS, BODY_COLORS, BODY_IDS, FACE_IDS, HAT_IDS, PET_IDS, characterQueries,
  isRewardAccessory, isRewardHat, type Appearance, type BodyColor, type MyCharacter, type RewardId,
} from "@/entities/character";
import { Skeleton } from "@/shared/ui/skeleton";
import { updateCharacter } from "../api/update-character";
import { CharacterPreview } from "./character-preview";
import styles from "./wardrobe.module.css";

const SLOTS = ["body", "hat", "face", "accessory", "pet"] as const;
type Slot = typeof SLOTS[number];
const ICONS = { body: Palette, hat: Crown, face: Smile, accessory: Gem, pet: PawPrint };
/** The 4×4 atlas is rendered from the same hats, accessories, faces and whale as the stage. */
const ART = [
  "crown", "star-crown", "flame-crown", "ribbon", "beret", "headphones", "flower", "default",
  "smile", "sparkle", "sleepy", "scarf", "bowtie", "glasses", "gold-necklace", "moon-whale",
];

function ItemArt({ slot, item }: { slot: Slot; item: string | null }) {
  if (!item) {
    const Icon = ICONS[slot];
    return <Icon aria-hidden className={styles.ghost} />;
  }
  if (slot === "body") {
    return <span aria-hidden className={styles.swatch} style={{ "--swatch": BODY_COLORS[item as BodyColor] } as CSSProperties} />;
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
  onEquip: (appearance: Appearance) => void;
};

function Bag({ appearance, unlocked, onEquip, pending = false, failed = false, loadFailed = false }: Omit<InventoryData, "appearance"> & {
  appearance?: Appearance;
  pending?: boolean;
  failed?: boolean;
  loadFailed?: boolean;
}) {
  const t = useTranslations("character");
  const [slot, setSlot] = useState<Slot>("hat");
  const [announcement, announce] = useState("");
  const items: Record<Slot, readonly string[]> = {
    body: BODY_IDS, face: FACE_IDS,
    hat: HAT_IDS.filter((id) => !isRewardHat(id) || unlocked.includes(id)),
    accessory: ACCESSORY_IDS.filter((id) => !isRewardAccessory(id) || unlocked.includes(id)),
    pet: PET_IDS.filter((id) => unlocked.includes(id)),
  };
  const required = slot === "body" || slot === "face";
  const label = (category: Slot, id: string) => t(`${category}.${id}` as Parameters<typeof t>[0]);
  function equip(item: string) {
    if (!appearance) return;
    const selected = appearance[slot] === item;
    if (pending || (selected && required)) return;
    onEquip({ ...appearance, [slot]: selected ? null : item });
    announce(t(selected ? "removedItem" : "equippedItem", { item: label(slot, item) }));
  }

  return (
    <div className={styles.inventory}>
      <div className={styles.layout}>
        <div className={styles.loadout}>
          <CharacterPreview appearance={appearance} />
          <section className={styles.equipment}>
            <h2><Shirt aria-hidden />{t("equipment")}</h2>
            <div className={styles.slots}>
              {SLOTS.map((category) => {
                const id = appearance?.[category] ?? null;
                const name = id ? label(category, id) : t("emptySlot");
                return <button key={category} type="button" className={styles.slot} disabled={!appearance} onClick={() => setSlot(category)}
                  aria-label={`${t(`sections.${category}`)} · ${name}`} title={name}>
                  <span className={styles.socket} data-empty={!id}><ItemArt slot={category} item={id} /></span>
                  <span>{t(`sections.${category}`)}</span>
                </button>;
              })}
            </div>
          </section>
        </div>

        <section className={styles.bag}>
          <header className={styles.bagHeader}>
            <span className={styles.bagIcon}><Backpack aria-hidden /></span>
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
                const selected = appearance[slot] === item;
                const action = selected ? required ? t("equipped") : t("unequip") : t("equip");
                return <button key={item} type="button" className={styles.tile} aria-pressed={selected}
                  aria-label={`${label(slot, item)} · ${action}`} disabled={pending}
                  aria-disabled={pending || (required && selected)} onClick={() => equip(item)}>
                  <span className={styles.itemStage}>
                    <ItemArt slot={slot} item={item} />
                    {selected ? <span className={styles.check} aria-label={t("equipped")}><Check aria-hidden /></span> : null}
                  </span>
                  <span className={styles.itemName}>{label(slot, item)}</span>
                  <span className={styles.action}>{action}</span>
                </button>;
              })}
            </div> : <div className={styles.empty}><CircleDashed aria-hidden /><span>{t("emptyPet")}</span></div>}
          </div>
          <p className={failed ? styles.error : "sr-only"} role="status">{failed ? t("saveFailed") : pending ? t("saving") : announcement}</p>
        </section>
      </div>
    </div>
  );
}

function MemberInventory() {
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
  return <Bag appearance={data?.appearance} unlocked={data?.unlocked ?? []} onEquip={mutation.mutate}
    pending={mutation.isPending} failed={mutation.isError} loadFailed={!data && isError} />;
}

export function CharacterInventory({ guest }: { guest?: InventoryData } = {}) {
  return guest ? <Bag {...guest} /> : <MemberInventory />;
}

export { CharacterInventory as CharacterEditor };
