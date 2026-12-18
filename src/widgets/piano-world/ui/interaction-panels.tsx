"use client";

import type { HuntingField } from "../engine/hunting-field";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Anchor, ArrowLeft, Drum, Flower2, LockKeyhole, LogIn, MapPin, Piano, Waves, Waypoints, X, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { GOOGLE_LOGIN_URL } from "@/features/auth";
import { withNextParam } from "@/shared/lib/safe-next-path";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogDescription } from "@/shared/ui/dialog";
import type { ChordCard } from "../engine/chord-cards";
import type { PianoWorldCopy } from "./copy";
import { WARP_STONES, type WarpStoneId } from "../engine/island";
import { HUD_FOCUS } from "./hud/surface";
import { WorldMenuContent } from "./hud/world-menu";
import menu from "./hud/world-menu.module.css";
import { WorldDestination } from "./hud/world-destination";
import warp from "./hud/world-destination.module.css";

function PanelShell({
  title,
  onClose,
  closeLabel,
  children,
}: {
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: ReactNode;
}) {
  return (
    // The scrim is light on purpose: the world keeps going behind a panel, and you should
    // still see it. The panel's own shadow is what lifts it off the scene.
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-foreground/20 p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label={title}
        className="max-h-full w-full max-w-sm overflow-y-auto rounded-container border border-border bg-card p-5 shadow-[0_2px_4px_var(--palette-gray-alpha-400),0_16px_40px_-8px_rgba(28,27,25,0.35)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:slide-in-from-bottom-2 motion-safe:duration-200 motion-safe:ease-out"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold -tracking-[0.01em] text-foreground">{title}</h2>
          {/* a 40px target whose icon still lines up with the panel's padding (hence the negative margin) */}
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className={cn(
              HUD_FOCUS,
              "-my-2 -mr-2.5 flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground active:bg-secondary-hover motion-reduce:transition-none",
            )}
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const WHITE_INDEX = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];

/** Two-octave diagram with the chord tones dotted (chord-book style). */
function MiniKeyboard({ positions }: { positions: number[] }) {
  const marked = new Set(positions);
  const W = 22, H = 92, BW = 13, BH = 56;
  const semis = Array.from({ length: 24 }, (_, i) => i);
  const whiteX = (s: number) => 1 + (Math.floor(s / 12) * 7 + WHITE_INDEX[s % 12]) * W;
  const blackX = (s: number) => whiteX(s) + W - BW / 2;
  return (
    <svg viewBox={`0 0 ${14 * W + 2} ${H + 2}`} className="mt-5 block h-auto w-full" aria-hidden>
      {semis.filter((s) => !IS_BLACK[s % 12]).map((s) => (
        <g key={s}>
          <rect x={whiteX(s)} y={1} width={W} height={H} rx={3} fill="var(--card)" stroke="var(--outline)" strokeOpacity={0.45} />
          {marked.has(s) ? <circle cx={whiteX(s) + W / 2} cy={H - 14} r={6} fill="var(--foreground)" /> : null}
        </g>
      ))}
      {semis.filter((s) => IS_BLACK[s % 12]).map((s) => (
        <g key={s}>
          <rect x={blackX(s)} y={1} width={BW} height={BH} rx={2} fill="var(--foreground)" />
          {marked.has(s) ? <circle cx={blackX(s) + BW / 2} cy={BH - 11} r={4.5} fill="var(--card)" /> : null}
        </g>
      ))}
    </svg>
  );
}

export function ChordCardPanel({
  card,
  copy,
  onClose,
  onPlay,
}: {
  card: ChordCard;
  copy: PianoWorldCopy;
  onClose: () => void;
  onPlay: () => void;
}) {
  return (
    <PanelShell title={copy.cardTitle} onClose={onClose} closeLabel={copy.close}>
      <p className="mt-5 text-4xl font-semibold -tracking-[0.03em] text-foreground">{card.name}</p>
      <p className="mt-1 text-sm font-medium tracking-[0.04em] tabular-nums text-muted-foreground">
        {card.labels.join(" – ")}
      </p>
      <MiniKeyboard positions={card.positions} />
      <p className="mt-4 break-keep text-sm leading-relaxed text-foreground/90">{copy.cards[card.key]}</p>
      <Button type="button" size="lg" onClick={onPlay} className="mt-5 w-full text-sm">
        {copy.cardPlay}
      </Button>
    </PanelShell>
  );
}

/**
 * Write a wish to the music box. Deliberately ephemeral: the text never
 * leaves this component's state and is discarded on send.
 */
export function WishPanel({
  copy,
  onClose,
  onSend,
}: {
  copy: PianoWorldCopy;
  onClose: () => void;
  onSend: () => void;
}) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => input.current?.focus(), []);

  return (
    <PanelShell title={copy.wishTitle} onClose={onClose} closeLabel={copy.close}>
      <textarea
        ref={input}
        aria-label={copy.wishTitle}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={200}
        rows={4}
        // 16px on touch: iOS zooms the page into any field set smaller than that
        className="mt-4 block w-full select-text resize-none rounded-control border border-input bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-fg-placeholder hover:border-control-border-hover focus-visible:border-control-border-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none pointer-coarse:text-base"
      />
      <Button
        type="button"
        size="lg"
        onClick={() => {
          setText("");
          onSend();
        }}
        className="mt-4 w-full text-sm"
      >
        {copy.wishSend}
      </Button>
    </PanelShell>
  );
}

const stoneIcons = {
  plaza: Piano,
  drums: Drum,
  tower: Anchor,
  falls: Waves,
} satisfies Record<WarpStoneId, LucideIcon>;

/** Pick an awake warp stone to jump to. Stones you haven't found yet show as locked. */
export function WarpPanel({
  from,
  awake,
  copy,
  onClose,
  onWarp,
}: {
  from: WarpStoneId;
  awake: ReadonlySet<WarpStoneId>;
  copy: Pick<PianoWorldCopy, "warpTitle" | "warpStones" | "warpHere" | "warpAsleep" | "close">;
  onClose: () => void;
  onWarp: (to: WarpStoneId) => void;
}) {
  const t = useTranslations("home.world");
  const discovered = WARP_STONES.filter(({ id }) => id === from || awake.has(id)).length;
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <WorldMenuContent
        icon={Waypoints}
        title={copy.warpTitle}
        closeLabel={copy.close}
        className={warp.window}
        headingExtra={
          <span className={menu.subtitle}>{t("warpProgress", { count: discovered, total: WARP_STONES.length })}</span>
        }
      >
        <div className={menu.panel}>
          <ul className={warp.destinations}>
            {WARP_STONES.map(({ id }) => {
              const here = id === from;
              const known = here || awake.has(id);
              const Icon = known ? stoneIcons[id] : LockKeyhole;
              return (
                <WorldDestination
                  key={id}
                  current={here}
                  locked={!known}
                  label={known ? undefined : copy.warpAsleep}
                  icon={<Icon size={known ? 22 : 17} strokeWidth={1.5} />}
                  status={here && <><MapPin size={15} strokeWidth={1.75} aria-hidden />{copy.warpHere}</>}
                  onSelect={() => onWarp(id)}
                >
                  {known ? copy.warpStones[id] : <span className={warp.hiddenName} aria-hidden>???</span>}
                </WorldDestination>
              );
            })}
          </ul>
          {discovered < WARP_STONES.length && <p className={warp.hint}>{t("warpHint")}</p>}
        </div>
      </WorldMenuContent>
    </Dialog>
  );
}

export function MeadowLoginPanel({ onClose, destination = "meadow" }: { onClose: () => void; destination?: HuntingField }) {
  const locale = useLocale();
  const t = useTranslations("home.world");
  function signIn() {
    window.location.assign(withNextParam(GOOGLE_LOGIN_URL, `/${locale}?region=${destination}`));
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <WorldMenuContent icon={Flower2} title={t("meadowGate.title")} closeLabel={t("close")} className={warp.window}>
        <div className={menu.panel}>
          <p className="mb-2 text-sm font-medium text-[var(--menu-gold)]">{t(`regions.${destination}`)}</p>
          <DialogDescription className="mb-5 text-[var(--menu-ink)] break-keep">
            {t("meadowGate.description")}
          </DialogDescription>
          <ul className={warp.destinations}>
            <WorldDestination current={false} locked={false} icon={<LogIn size={21} strokeWidth={1.5} />} onSelect={signIn}>
              {t("meadowGate.login")}
            </WorldDestination>
            <WorldDestination current={false} locked={false} icon={<ArrowLeft size={21} strokeWidth={1.5} />} onSelect={onClose}>
              {t("meadowGate.back")}
            </WorldDestination>
          </ul>
        </div>
      </WorldMenuContent>
    </Dialog>
  );
}
