import { useTranslations } from "next-intl";
import type { PlayableWeapon } from "@/entities/character";
import styles from "./wardrobe.module.css";

export function StarterSwordArt() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" className="size-full">
      <g transform="rotate(45 24 24)" strokeLinejoin="round">
        <path d="M24 -2 29 8 27 30H21L19 8Z" fill="#e4f8ff" stroke="#718897" strokeWidth="1.3" />
        <path d="m24 0 4 8-2 21h-2Z" fill="#87b6c1" />
        <path d="M24 5 26 10 24 27 22 10Z" fill="#136273" />
        <path d="M24 6v19l-1.6-15Z" fill="#40d5cc" />
        <path d="M21.6 32h4.8v11h-4.8z" fill="#553635" stroke="#e6ae5a" />
        <path d="m22 36 4-2m-4 6 4-2" stroke="#cc8850" strokeWidth="1.5" />
        <path d="M24 33Q14 34 11 25l8 4 5-3 5 3 8-4q-3 9-13 8Z" fill="#ebb15c" stroke="#ffe0a2" />
        <circle cx="24" cy="31" r="3.7" fill="#087d7b" stroke="#ffcf75" strokeWidth="1.6" />
        <path d="m24 28.6 1.6 2.4-1.6 2.4-1.6-2.4Z" fill="#8affed" />
        <path d="m24 41 4 3-4 3-4-3Z" fill="#ffcf75" />
      </g>
    </svg>
  );
}

export function StarterSwordSlot({ weapon }: { weapon: PlayableWeapon }) {
  const t = useTranslations("character");
  return (
    <div className={styles.slot}>
      <span className={styles.socket}>
        <StarterSwordArt />
      </span>
      <div className={styles.weaponInfo}>
        <div>
          <span>{t(weapon.weaponType)}</span>
          <strong>{t(weapon.id)}</strong>
        </div>
        <div>
          <span>{t("attackSpeed.label")}</span>
          <strong>{t(`attackSpeed.${weapon.speed}`)}</strong>
        </div>
      </div>
    </div>
  );
}
