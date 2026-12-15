"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { Armchair, FishingRod, Hand, Music2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import type { PianoWorldCopy } from "../copy";
import { EMOTES, type EmoteId, type InteractableId } from "../../engine/interactables";
import overlay from "./world-overlay.module.css";
import { HUD_CHIP, HUD_ENTER, HUD_FOCUS, HUD_PRESSABLE, HUD_SURFACE } from "./surface";

function ClapIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 13 5-6a1.35 1.35 0 0 1 2 1.8L9 13l6-7a1.35 1.35 0 0 1 2 1.8l-5 6 6-6a1.35 1.35 0 0 1 2 1.8l-5 6 4-3.7a1.35 1.35 0 0 1 2 1.8l-6.5 7a6.3 6.3 0 0 1-9-1L2 14a1.6 1.6 0 0 1 2.3-2.1L7 14" />
    <path d="M6 7 4 5m6-1V2m-7 7H1" />
  </svg>;
}

const emoteIcons = { wave: Hand, clap: ClapIcon, dance: Music2, sit: Armchair };

/** Keep reactions legible against the scene without changing the in-world bubbles. */
export function EmoteBar({ emote, onToggle, copy }: {
  emote: EmoteId | null;
  onToggle: (id: EmoteId) => void;
  copy: PianoWorldCopy;
}) {
  return <div className={overlay.emotes}>
    {EMOTES.map((id, i) => {
      const Icon = emoteIcons[id];
      return <button
        key={id}
        {...secondaryTouchButton}
        type="button"
        aria-keyshortcuts={String(i + 1)}
        onClick={() => onToggle(id)}
        aria-label={copy.emotes[id]}
        aria-pressed={emote === id}
        className={overlay.emote}
      >
        <span aria-hidden="true">{copy.emotes[id]}</span>
        <Icon aria-hidden="true" />
        <kbd aria-hidden="true">{i + 1}</kbd>
      </button>;
    })}
  </div>;
}

/** Lines from NPCs, the cat, the jukebox… */
export function SpeechBubble({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute bottom-[6.75rem] pointer-fine:max-[68rem]:bottom-[9.75rem] pointer-coarse:bottom-[16.5rem] pointer-coarse:landscape:bottom-[5.25rem] pointer-coarse:landscape:max-w-[clamp(10rem,100%-26rem,26rem)] left-1/2 w-max max-w-[min(26rem,calc(100%-2rem))] -translate-x-1/2"
    >
      {/* keyed by the line, so each new one arrives rather than swapping in place */}
      <div
        key={text}
        className={cn(
          HUD_SURFACE,
          HUD_ENTER,
          // Korean breaks between words, and the lines come out even: no last syllable left alone
          "relative text-balance break-keep rounded-container px-4 py-2.5 text-center text-sm leading-relaxed text-foreground",
        )}
      >
        {/* The tail points up, at whoever spoke in the world; down would point at the "E" prompt beneath. */}
        <span
          aria-hidden
          className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 rounded-tl-[3px] border-l border-t border-border bg-card"
        />
        {text}
      </div>
    </div>
  );
}

/**
 * The bottom-centre action: a keycap (hidden on touch, where the pill itself
 * is the button) and what pressing it does.
 */
function ActionPrompt({ onPress, children, fishing = false }: { onPress: () => void; children: ReactNode; fishing?: boolean }) {
  return (
    <button
      type="button"
      {...secondaryTouchButton}
      onClick={onPress}
      className={cn(
        HUD_CHIP,
        HUD_PRESSABLE,
        HUD_ENTER,
        fishing && "pointer-coarse:hidden",
        "absolute bottom-6 pointer-fine:max-[68rem]:bottom-24 pointer-coarse:bottom-[12.75rem] pointer-coarse:landscape:bottom-6 left-1/2 flex h-10 -translate-x-1/2 items-center gap-2 whitespace-nowrap pl-2.5 pr-4 text-sm font-semibold text-foreground pointer-coarse:h-11 pointer-coarse:pl-4",
      )}
    >
      <kbd className="flex h-6 min-w-6 items-center justify-center rounded-md border border-control-border bg-background px-1.5 font-sans text-xs font-semibold text-muted-foreground shadow-[0_1px_0_var(--palette-gray-alpha-400)] pointer-coarse:hidden">
        E
      </kbd>
      {children}
    </button>
  );
}

/** "E — Pet the cat": also a tap target on touch screens. */
export function InteractPrompt({
  nearby,
  onInteract,
  copy,
}: {
  nearby: InteractableId | null;
  onInteract: (id: InteractableId) => void;
  copy: PianoWorldCopy;
}) {
  if (!nearby) return null;
  const fishing = nearby === "hallFishing" || nearby === "hallFrontFishing" || nearby === "hallSpringFishing" || nearby === "hallStreamFishing";
  return (
    <>
      <ActionPrompt fishing={fishing} onPress={() => onInteract(nearby)}>{copy.interact[nearby]}</ActionPrompt>
      {fishing && (
        <button type="button" {...secondaryTouchButton} aria-label={copy.interact[nearby]} onClick={() => onInteract(nearby)}
          className={cn(HUD_FOCUS, "absolute bottom-[calc(1.75rem+env(safe-area-inset-bottom))] right-[calc(6rem+env(safe-area-inset-right))] hidden size-14 touch-manipulation select-none place-items-center rounded-full border border-white/80 bg-sky-800/95 text-white shadow-[inset_0_-2px_3px_#082f4955,0_2px_6px_#15162055] active:bg-sky-900 pointer-coarse:grid landscape:right-[calc(5.5rem+env(safe-area-inset-right))] landscape:size-12")}>
          <FishingRod aria-hidden className="size-6" />
        </button>
      )}
    </>
  );
}

/** "E — Warp": shown at a warp stone. */
export function WarpPrompt({ onUse, copy }: { onUse: () => void; copy: PianoWorldCopy }) {
  return <ActionPrompt onPress={onUse}>{copy.warpUse}</ActionPrompt>;
}
