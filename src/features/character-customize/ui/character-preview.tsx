"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";
import { ChevronLeft, ChevronRight, Scan } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Appearance, TailorLook } from "@/entities/character";
import { Skeleton } from "@/shared/ui/skeleton";
import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import styles from "./wardrobe.module.css";

const CharacterPreviewCanvas = dynamic(() => import("./character-preview-canvas").then((m) => m.CharacterPreviewCanvas), {
  ssr: false,
  loading: () => <Skeleton className={styles.previewLoading} />,
});

export function CharacterPreview({ appearance, tailoring }: { appearance?: Appearance; tailoring?: TailorLook }) {
  const t = useTranslations("character");
  const spin = useRef(0.13);
  const drag = useRef<number | null>(null);
  const redraw = useRef<(() => void) | null>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  function rotate(amount: number) {
    spin.current += amount;
    redraw.current?.();
  }
  return (
    <section className={styles.preview} aria-label={t("preview")}>
      <div className={styles.stageHeading}><Scan aria-hidden /><h2>{t("preview")}</h2></div>
      <div className={styles.scene}
        onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (drag.current !== null) {
            rotate((e.clientX - drag.current) * 0.012);
            drag.current = e.clientX;
          }
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        {appearance ? <CharacterPreviewCanvas appearance={appearance} tailoring={tailoring} spin={spin} redrawRef={redraw} reduced={reduced} />
          : <Skeleton className={styles.previewLoading} />}
      </div>
      <div className={styles.rotation}>
        <button type="button" aria-label={t("turnLeft")} onClick={() => rotate(-Math.PI / 6)}><ChevronLeft aria-hidden /></button>
        <span>{t("dragHint")}</span>
        <button type="button" aria-label={t("turnRight")} onClick={() => rotate(Math.PI / 6)}><ChevronRight aria-hidden /></button>
      </div>
    </section>
  );
}
