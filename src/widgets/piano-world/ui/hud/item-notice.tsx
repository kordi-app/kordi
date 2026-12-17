"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { PET_IDS, REWARD_ACCESSORIES, TAILOR_PRICES, tailorSlot, type TailorItemId } from "@/entities/character";
import { ItemArt } from "@/features/character-customize";
import type { WorldItem } from "../hooks/use-item-notices";
import type { PianoWorldCopy } from "../copy";
import styles from "./course-hud.module.css";

function isTailored(item: WorldItem): item is TailorItemId {
  return Object.hasOwn(TAILOR_PRICES, item);
}

export function ItemNotice({ item, guest, copy }: {
  item: WorldItem;
  guest: boolean;
  copy: Pick<PianoWorldCopy, "necklaceGuestNote" | "broochFound">;
}) {
  const t = useTranslations("home.world");
  const character = useTranslations("character");
  const shop = useTranslations("tailor");
  const tailored = isTailored(item);
  const slot = tailored ? ({ garment: "garment", headwear: "hat", trinket: "accessory" } as const)[tailorSlot(item)]
    : PET_IDS.some(id => id === item) ? "pet"
    : REWARD_ACCESSORIES.some(id => id === item) ? "accessory" : "hat";
  const name = tailored ? shop(`items.${item}.name`) : character(`${slot}.${item}` as Parameters<typeof character>[0]);
  const note = item === "gold-necklace" && guest ? copy.necklaceGuestNote
    : item === "musicbox-brooch" ? copy.broochFound : null;
  return <div className={styles.notice} data-world-item={item}>
    <span className={styles.art}><ItemArt slot={slot} item={item} tailored={tailored} /></span>
    <div>
      <span className={styles.earned}>
        <Sparkles size={14} strokeWidth={1.6} aria-hidden />
        {t("acquired", { category: character(`sections.${slot}`) })}
      </span>
      <strong>{name}</strong>
      {note && <p>{note}</p>}
    </div>
  </div>;
}
