"use client";

import { useCallback, useEffect, useId, useRef, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { JumpIcon } from "./jump-icon";
import { cn } from "@/shared/lib/utils";
import { HUD_FOCUS } from "./surface";

const DEAD_ZONE = 0.12;

function usePadRelease(release: () => void) {
  useEffect(() => {
    const visibilityChanged = () => { if (document.hidden) release(); };
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("blur", release);
    window.addEventListener("resize", release);
    window.addEventListener("pagehide", release);
    return () => {
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("blur", release);
      window.removeEventListener("resize", release);
      window.removeEventListener("pagehide", release);
      release();
    };
  }, [release]);
}

type StickProps = {
  onMove: (x: number, z: number) => void;
  aiming?: boolean;
};

export function TouchStick({ onMove, aiming = false }: StickProps) {
  const t = useTranslations("a11y");
  const hint = useId();
  const thumb = useRef<HTMLSpanElement>(null);
  const stick = useRef<{ pointer: number; x: number; y: number; radius: number } | null>(null);

  const releaseStick = useCallback(() => {
    if (!stick.current) return;
    stick.current = null;
    thumb.current?.style.removeProperty("transform");
    onMove(0, 0);
  }, [onMove]);
  usePadRelease(releaseStick);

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
  return (
    <div
      role="group" aria-label={t(aiming ? "rodStick" : "moveStick")} aria-describedby={hint}
      onPointerDown={grabStick} onPointerMove={steer}
      onPointerUp={endStick} onPointerCancel={endStick} onLostPointerCapture={endStick}
      onContextMenu={(e) => e.preventDefault()}
      className="bottom-[calc(1rem+env(safe-area-inset-bottom))] absolute left-[calc(1rem+env(safe-area-inset-left))] hidden size-28 touch-none select-none place-items-center rounded-full border border-white/55 bg-slate-950/35 shadow-[inset_0_1px_5px_#10152552,0_2px_6px_#1015253d] pointer-coarse:grid landscape:size-24"
    >
      <span id={hint} className="sr-only">{t(aiming ? "rodStickHint" : "moveStickHint")}</span>
      <span aria-hidden className="pointer-events-none absolute inset-[12%] rounded-full border border-white/25" />
      <span
        ref={thumb} data-stick-thumb="" aria-hidden
        className="pointer-events-none grid size-[40%] place-items-center rounded-full border border-white/85 bg-stone-100/95 shadow-[inset_0_-2px_3px_#534b423d,0_2px_5px_#15162055]"
      >
        <span className="size-[30%] rounded-full border border-stone-500/30 bg-stone-300/35" />
      </span>
    </div>
  );
}

export function TouchControls({ onMove, onJump }: Pick<StickProps, "onMove"> & { onJump: (pressed: boolean) => void }) {
  const t = useTranslations("a11y");
  const jumpPointer = useRef<number | null>(null);
  const releaseJump = useCallback(() => {
    if (jumpPointer.current !== null) onJump(false);
    jumpPointer.current = null;
  }, [onJump]);
  usePadRelease(releaseJump);
  function endJump(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerId !== jumpPointer.current) return;
    releaseJump();
  }
  return (
    <>
      <TouchStick onMove={onMove} />
      <button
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
        <JumpIcon aria-hidden className="size-7" />
      </button>
    </>
  );
}
