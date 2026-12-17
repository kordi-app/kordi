"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { Armchair, FlaskRound, Music, FishingRod, Hand, Music2, Scissors, Waypoints, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import type { PianoWorldCopy } from "../copy";
import { EMOTES, type EmoteId, type InteractableId } from "../../engine/interactables";
import { emoteKeys } from "../world-keys";
import overlay from "./world-overlay.module.css";
import { HUD_ENTER, HUD_SURFACE } from "./surface";

function ClapIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 13 5-6a1.35 1.35 0 0 1 2 1.8L9 13l6-7a1.35 1.35 0 0 1 2 1.8l-5 6 6-6a1.35 1.35 0 0 1 2 1.8l-5 6 4-3.7a1.35 1.35 0 0 1 2 1.8l-6.5 7a6.3 6.3 0 0 1-9-1L2 14a1.6 1.6 0 0 1 2.3-2.1L7 14" />
    <path d="M6 7 4 5m6-1V2m-7 7H1" />
  </svg>;
}

export const emoteIcons = { wave: Hand, clap: ClapIcon, dance: Music2, sit: Armchair };

/** Keep reactions legible against the scene without changing the in-world bubbles. */
export function EmoteBar({ emote, onToggle, copy, hunting }: {
  hunting?: boolean;
  emote: EmoteId | null;
  onToggle: (id: EmoteId) => void;
  copy: PianoWorldCopy;
}) {
  return <div className={overlay.emotes} data-hunting={hunting ? "" : undefined}>
    {EMOTES.map(id => {
      const Icon = emoteIcons[id];
      return <button
        key={id}
        {...secondaryTouchButton}
        type="button"
        aria-keyshortcuts={emoteKeys[id]}
        onClick={() => onToggle(id)}
        aria-label={copy.emotes[id]}
        aria-pressed={emote === id}
        className={overlay.emote}
      >
        <span aria-hidden="true">{copy.emotes[id]}</span>
        <Icon aria-hidden="true" />
        <kbd aria-hidden="true">{emoteKeys[id]}</kbd>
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

/** The same action is available by key, click or tap. */
function ActionPrompt({ onPress, children, fishing, icon: Icon }: {
  onPress: () => void;
  children: ReactNode;
  fishing?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button type="button" {...secondaryTouchButton} onClick={onPress} aria-keyshortcuts="E"
      className={cn(overlay.action, fishing && overlay.rod, HUD_ENTER)}>
      <kbd aria-hidden>E</kbd>
      {Icon && <Icon aria-hidden strokeWidth={1.6} />}
      <span>{children}</span>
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
    <ActionPrompt fishing={fishing} icon={fishing ? FishingRod : nearby === "hallTailor" ? Scissors : nearby === "lumi" ? Music : nearby === "apothecary" ? FlaskRound : undefined} onPress={() => onInteract(nearby)}>
      {copy.interact[nearby]}
    </ActionPrompt>
  );
}

/** "E — Warp": shown at a warp stone. */
export function WarpPrompt({ onUse, copy }: { onUse: () => void; copy: PianoWorldCopy }) {
  return <ActionPrompt icon={Waypoints} onPress={onUse}>{copy.warpUse}</ActionPrompt>;
}
