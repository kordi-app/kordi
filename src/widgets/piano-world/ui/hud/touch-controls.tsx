"use client";

import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { ChevronsUp } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { HUD_FOCUS } from "./surface";

const DEAD_ZONE = 0.12;

export function TouchControls({ onMove, onJump, reposition = false }: {
  onMove: (x: number, z: number) => void;
  reposition?: boolean;
  onJump: (pressed: boolean) => void;
}) {
  const t = useTranslations("a11y");
  const thumb = useRef<HTMLSpanElement>(null);
  const stick = useRef<{ pointer: number; x: number; y: number; radius: number } | null>(null);
  const jumpPointer = useRef<number | null>(null);

  const releaseStick = useCallback(() => {
    if (!stick.current) return;
    stick.current = null;
    thumb.current?.style.removeProperty("transform");
    onMove(0, 0);
  }, [onMove]);
  const releaseJump = useCallback(() => {
    if (jumpPointer.current === null) return;
    jumpPointer.current = null;
    onJump(false);
  }, [onJump]);
  useEffect(() => {
    const reset = () => {
      releaseStick();
      releaseJump();
    };
    const visibilityChanged = () => { if (document.hidden) reset(); };
    window.addEventListener("blur", reset);
    window.addEventListener("resize", reset);
    window.addEventListener("pagehide", reset);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("resize", reset);
      window.removeEventListener("pagehide", reset);
      document.removeEventListener("visibilitychange", visibilityChanged);
      reset();
    };
  }, [releaseStick, releaseJump]);

  function steer(e: PointerEvent<HTMLDivElement>) {
    const pad = stick.current;
    if (!pad || e.pointerId !== pad.pointer) return;
    const dx = e.clientX - pad.x;
    const dy = e.clientY - pad.y;
    const distance = Math.hypot(dx, dy);
    const limit = Math.max(distance, pad.radius);
    const x = dx / limit;
    const z = dy / limit;
    if (thumb.current) thumb.current.style.transform = `translate3d(${x * pad.radius}px, ${z * pad.radius}px, 0)`;
    const throwRatio = Math.min(distance / pad.radius, 1);
    // A resting thumb can wobble a little. Remap the remaining travel smoothly to full speed.
    const gain = throwRatio > DEAD_ZONE ? (throwRatio - DEAD_ZONE) / ((1 - DEAD_ZONE) * throwRatio) : 0;
    onMove(x * gain, z * gain);
  }

  function grabStick(e: PointerEvent<HTMLDivElement>) {
    if (stick.current || e.button !== 0 || !thumb.current) return;
    const pad = e.currentTarget.getBoundingClientRect();
    const radius = (pad.width - thumb.current.offsetWidth) / 2;
    if (radius <= 0) return;
    stick.current = { pointer: e.pointerId, x: pad.left + pad.width / 2, y: pad.top + pad.height / 2, radius };
    e.currentTarget.setPointerCapture(e.pointerId);
    steer(e);
  }
  function endStick(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId === stick.current?.pointer) releaseStick();
  }
  function endJump(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId === jumpPointer.current) releaseJump();
  }

  return (
    <>
      <div
        role="group" aria-label={t("moveStick")} aria-description={t("moveStickHint")}
        onPointerDown={grabStick} onPointerMove={steer}
        onPointerUp={endStick} onPointerCancel={endStick} onLostPointerCapture={endStick}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(reposition ? "bottom-[min(49dvh,22rem)]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]", "absolute left-[calc(1rem+env(safe-area-inset-left))] hidden size-28 touch-none select-none place-items-center rounded-full border border-white/55 bg-slate-950/35 shadow-[inset_0_1px_5px_#10152552,0_2px_6px_#1015253d] pointer-coarse:grid landscape:size-24")}
      >
        <span aria-hidden className="pointer-events-none absolute inset-[12%] rounded-full border border-white/25" />
        <span
          ref={thumb} data-stick-thumb="" aria-hidden
          className="pointer-events-none grid size-[40%] place-items-center rounded-full border border-white/85 bg-stone-100/95 shadow-[inset_0_-2px_3px_#534b423d,0_2px_5px_#15162055]"
        >
          <span className="size-[30%] rounded-full border border-stone-500/30 bg-stone-300/35" />
        </span>
      </div>
      {!reposition && <button
        type="button" aria-label={t("jump")}
        onPointerDown={(e) => {
          if (e.button !== 0 || jumpPointer.current !== null) return;
          jumpPointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          onJump(true);
        }}
        onPointerUp={endJump} onPointerCancel={endJump} onLostPointerCapture={endJump}
        onClick={(e) => {
          // Native keyboard or assistive-technology activation produces a click without a pointer.
          if (e.detail === 0) {
            onJump(true);
            onJump(false);
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={cn(HUD_FOCUS, "absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] right-[calc(1.25rem+env(safe-area-inset-right))] hidden size-16 touch-none select-none items-center justify-center rounded-full border border-white/75 bg-stone-100/90 text-stone-800 shadow-[inset_0_-2px_3px_#534b423d,0_2px_6px_#15162055] active:bg-stone-200 pointer-coarse:flex landscape:size-14")}
      >
        <ChevronsUp aria-hidden className="size-7" />
      </button>}
    </>
  );
}
