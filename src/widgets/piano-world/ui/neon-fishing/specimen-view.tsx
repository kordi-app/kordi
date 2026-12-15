"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { RotateCcw, RotateCw } from "lucide-react";
import type { FishRecord } from "../../lib/fish-record";
import type { Fish } from "../../lib/neon-fishing";
import book from "./collection.module.css";
import type { SpecimenStudio } from "./models/specimen";

export function FishPlate({ fish, className, src }: { fish: Fish; className: string; src?: string }) {
  return (
    <picture className={className}>
      <img alt="" className="size-full object-contain" src={src ?? `/world/fish/${fish}.webp`} width={420} height={232} />
    </picture>
  );
}

export function FishSpecimen({ fish, record, history, collection }: { fish: Fish; record?: FishRecord; history?: boolean; collection?: boolean }) {
  const color = record?.last.color;
  const filter = color === "gold" ? "sepia(1) saturate(3.2) brightness(1.2)" :
    color === "pearl" ? "saturate(.28) brightness(1.5)" : undefined;
  const t = useTranslations("neonFishing");
  const canvas = useRef<HTMLCanvasElement>(null);
  const studio = useRef<SpecimenStudio | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let active = true;
    let observer: ResizeObserver | undefined;
    // A poster is visible immediately, including on devices without a second WebGL context.
    import("./models/specimen")
      .then(({ SpecimenStudio }) => {
        if (!active) return;
        const scene = new SpecimenStudio(target);
        studio.current = scene;
        const resize = () =>
          scene.resize(target.clientWidth, target.clientHeight, Math.min(window.devicePixelRatio, 2));
        observer = new ResizeObserver(resize);
        observer.observe(target);
        resize();
        setReady(true);
      })
      .catch(() => {});
    return () => {
      active = false;
      observer?.disconnect();
      studio.current?.dispose();
      studio.current = null;
    };
  }, []);
  useEffect(() => {
    if (ready) studio.current?.show(fish);
  }, [fish, ready]);
  const turnButton = collection ? book.turn :
    "grid size-11 place-items-center rounded-full text-[#d8ece7] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#e8d29f]";
  return (
    <div className={collection ? book.specimen : "overflow-hidden rounded-lg border border-[#506b72] bg-[#17323d]"}>
      <div
        style={{ filter }}
        role="img"
        aria-label={t("specimen", { fish: t(fish) })}
        className={collection ? book.stage : "relative h-[clamp(7.5rem,20dvh,12rem)] w-full bg-[radial-gradient(ellipse_at_center,#33515a,#152e39_80%)]"}
      >
        {!ready ? <FishPlate fish={fish} className="absolute inset-0 block size-full" /> : null}
        <canvas
          ref={canvas}
          aria-hidden
          className="absolute inset-0 size-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            const from = drag.current;
            if (!from || e.pointerId !== from.id) return;
            studio.current?.turn((from.x - e.clientX) * 0.014, (e.clientY - from.y) * 0.008);
            from.x = e.clientX;
            from.y = e.clientY;
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        />
      </div>
      {record && <div className={collection ? book.record : "px-3 pt-2 text-xs leading-5 text-[#eaf8ff]"}>
        <p>{t("latestCatch")} · {(record.last.mm / 10).toFixed(1)} cm · {record.last.grams < 1000 ? record.last.grams + " g" : record.last.grams / 1000 + " kg"} · {t(`fishColor.${record.last.color}`)}</p>
        {!history && (record.last.at === record.longest.at || record.last.at === record.heaviest.at) &&
          <strong className="text-[#ffdc8c]">{t("newBest")}</strong>}
        {history && <p>{t("longest")} {record.longest.mm / 10} cm · {t("heaviest")} {record.heaviest.grams / 1000} kg</p>}
        {history && record.rare && <p className="text-[#ffdc8c]">{t("rareCatch")} · {t(`fishColor.${record.rare.color}`)} · {record.rare.mm / 10} cm</p>}
      </div>}
      <div className={collection ? book.caption : "flex items-center justify-between border-t border-[#43606b] px-2 text-sm"}>
        <span className={collection ? book.name : "pl-1.5 font-semibold"}>{t(fish)}</span>
        {ready ? (
          <div className="flex">
            <button
              type="button"
              aria-label={t("turnLeft")}
              className={turnButton}
              onClick={() => studio.current?.turn(-Math.PI / 6)}
            >
              <RotateCcw aria-hidden size={16} />
            </button>
            <button
              type="button"
              aria-label={t("turnRight")}
              className={turnButton}
              onClick={() => studio.current?.turn(Math.PI / 6)}
            >
              <RotateCw aria-hidden size={16} />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
