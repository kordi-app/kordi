import { useTranslations } from "next-intl";
import styles from "./wardrobe.module.css";

export function StarterRodSlot({ showCategory }: { showCategory: boolean }) {
  const t = useTranslations("character");
  return (
    <div className={styles.slot}>
      <span className={styles.socket}>
        <svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" className="size-full">
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 39 22 22 Q30 12 40 8" stroke="#172134" strokeWidth="4.6" />
            <path d="m13 34 9-12q8-10 18-14" stroke="#efcd92" strokeWidth="2.4" />
            <path d="m8 39 7-9" stroke="#c78750" strokeWidth="4.2" />
            <path d="m13 33 3-4" stroke="#ffdfa3" strokeWidth="3.5" />
            <path d="M37 10q-1 8-3.4 15" stroke="#b9dadc" strokeWidth="1.1" />
            <path d="m17.5 29.5 2.3 2.6" stroke="#adbbcd" strokeWidth="1.6" />
            <circle cx="19.5" cy="31.5" r="3" stroke="#1c293a" strokeWidth="1.8" fill="#9dbac4" />
            <circle cx="19.5" cy="31.5" r="1" fill="#3d5969" />
            <path d="m33.8 23.5-.6 2.8m-.9 4.1-.4 2.3" stroke="#e5d7b2" strokeWidth="1.1" />
          </g>
          <g transform="rotate(13 33 28)">
            <ellipse cx="33" cy="28" rx="2.5" ry="3.5" fill="#f1ead6" />
            <path d="M30.5 28a2.5 3.5 0 0 1 5 0Z" fill="#ef866f" />
          </g>
        </svg>
      </span>
      {showCategory ? <><span>{t("sections.rod")}</span><strong>{t("starterRod")}</strong></> : <span>{t("starterRod")}</span>}
    </div>
  );
}
