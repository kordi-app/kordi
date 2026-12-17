"use client";

import { secondaryTouchButton } from "@/shared/lib/dom/secondary-touch-button";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CATCH_SHOW_MS, IDLE_ROD, nibbleOffsets, type RodAction } from "@/entities/character";
import { FishingFoodSelect } from "./food-select";
import { weatherAt, worldNow, worldTime } from "../../world-clock";
import { specimen } from "../../lib/fish-record";
import { fishBehavior, SEARCH_MS, SPLASH_MS } from "../../lib/fishing-encounter";
import { BookOpen, FishingRod, Timer, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { shouldIgnoreKey } from "@/shared/lib/dom/should-ignore-key";
import { cn } from "@/shared/lib/utils";
import {
  BAIT_OFFERS,
  hasNoteWallet,
  basketValue,
  castBlocksNewLine,
  daytimeFishing,
  FISH,
  REEL_PRICE,
  REEL_WINDOW,
  SPECIES,
  type Fish,
  type FishingCast,
  type FishingSite,
  type FishingAction,
  type FishingLedger,
  type FishingReceipt,
} from "../../lib/neon-fishing";
import { baitSpecies, shadowCell, shadowSpecies, SHADOW_PROFILES } from "../../fishing-water";
import { fishingHabitat, isFishingWater } from "../../engine/hall-shore";
import { fishingTransaction, isHarborPriceConflict, subscribeHarbor } from "../../lib/neon-fishing-store";
import type { RefObject } from "react";
import { fishingSite, type MarketStop } from "../../engine/neon-stops";
import { FishGuide } from "./fish-guide";
import { FishPlate, FishSpecimen } from "./specimen-view";
import { createFishingReel } from "../../audio/fishing-reel";
import { createFishingBites, playRareApproach } from "../../audio/fishing-bite";
import { FishingArt } from "./art";
import { TouchStick } from "../hud/touch-controls";
import { AIM_ARROWS, isAimArrow, type AimArrow, type AimResult, type FishingAim } from "./aim";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import { NoteAmount, NoteBalance } from "../hud/note-balance";
import menu from "../hud/world-menu.module.css";
import journal from "./journal.module.css";

type PanelProps = {
  kind: MarketStop;
  handheld?: boolean;
  suspended?: boolean;
  owner: string;
  onClose: () => void;
  onAimReadyChange?: (enabled: boolean) => void;
  aim?: RefObject<FishingAim | null>;
  onGuestFishing?: (kind: "cast" | "catch", detail: FishingSite | Fish) => void;
  onRod?: (action: RodAction & { preparedFish?: Fish }, fish?: Fish) => void;
};
const primary =
  "min-h-11 w-full rounded-lg border border-[#e7ca8a] bg-[#f4d792] px-4 font-bold text-[#24313c] hover:bg-[#ffe7b4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9be5df] disabled:cursor-default disabled:border-[#506169] disabled:bg-[#364850] disabled:text-[#ced8d3]";
const plate = "rounded-lg border border-[#52696f] bg-[#20333c]";
// An input aimed at the previous prompt can land just after it changes.
const INPUT_GRACE_MS = 350;

function quietWater(cast: FishingCast) {
  const encounter = cast.encounter;
  return encounter?.outcome === "searching" && !encounter.frightened?.length &&
    encounter.notice >= SPLASH_MS + 3 * SEARCH_MS;
}

function FloatStamp({ submerged }: { submerged: boolean }) {
  return <span className={journal.float} aria-hidden>
    <svg viewBox="0 0 28 28" fill="none">
      <path d="M4 21c3-2 6-2 10 0s7 2 10 0M8 24c2-1 4-1 6 0s4 1 6 0" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
      {submerged
        ? <path d="m10 8 4 4 4-4m-8 5 4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        : <g transform="rotate(17 14 13)"><path d="M14 4v4" stroke="#654837" strokeWidth="1.5" strokeLinecap="round" />
          <ellipse cx="14" cy="13" rx="4.2" ry="5.7" fill="#fff2d7" stroke="#605244" strokeWidth="1.15" />
          <path d="M10.2 12.9c0-2.8 1.7-5 3.8-5s3.8 2.2 3.8 5h-7.6Z" fill="#be6247" />
        </g>}
    </svg>
  </span>;
}

function isFishingCanvas(target: EventTarget | null) {
  return target instanceof HTMLCanvasElement && target.closest("[data-fishing-world]") !== null;
}

function castRod(cast: FishingCast, fallback?: Extract<FishingAction, { type: "cast" }>): RodAction & { preparedFish?: Fish } {
  const fish = cast.encounter?.fish ?? cast.fish ?? (cast.school == null ? undefined
    : cast.shadow ? shadowSpecies(cast.site, shadowCell(cast.shadow), cast.school)
      : cast.lure && cast.target ? baitSpecies(cast.site, cast.target, cast.school) : undefined);
  if (fish) {
    // Warm this species while the float is out, including when a saved line is restored.
    void import("./models/caught-specimen").then(({ prepareCaughtSpecimen }) => prepareCaughtSpecimen(fish)).catch(() => {});
  }
  return { ...IDLE_ROD, preparedFish: fish, sample: fish ? specimen(fish, cast.shadow, cast.school ?? cast.started ?? cast.bite, cast.encounter?.generation) : undefined,
    lineId: cast.id, castAt: cast.started ?? fallback?.at ?? cast.bite - 4000,
    encounter: cast.encounter ? { ...cast.encounter, school: cast.school, grade: fish ? FISH[fish].grade : undefined,
      motion: fish ? FISH[fish].motion : undefined, minShore: fish ? FISH[fish].minShore : 0, behavior: fish ? fishBehavior(fish) : undefined } : undefined,
    target: cast.target ?? fallback?.target, dry: cast.dry, lure: cast.lure ?? undefined, lureKey: cast.shadow,
    lureProfile: fish ? SHADOW_PROFILES[fish] : undefined, biteAt: cast.bite, endAt: cast.end };
}

function restoredRod(cast: FishingCast | null, site: FishingSite): RodAction {
  return cast?.site === site && cast.end >= Date.now()
    ? castRod(cast)
    : IDLE_ROD;
}

export function NeonFishingPanel(props: PanelProps) {
  return <FishingPanelContent key={JSON.stringify([props.owner, props.kind])} {...props} />;
}

function FishingPanelContent({ kind, handheld = false, suspended = false, owner, onClose, onRod, onGuestFishing, aim, onAimReadyChange }: PanelProps) {
  const t = useTranslations("neonFishing");
  const wallet = useTranslations("wallet");
  const member = hasNoteWallet(owner);
  const [ledger, setLedger] = useState<FishingLedger | null>(null);
  const site: FishingSite | null = fishingSite(kind);
  const [bait, setBait] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [guide, setGuide] = useState(false);
  const guideId = useId();
  const [receipt, setReceipt] = useState<FishingReceipt | null>(null);
  const [roundResult, setRoundResult] = useState<{ count: number; coins?: number } | null>(null);
  const protectLine = useRef<{ id: string; until: number } | null>(null);
  const nextCastAt = useRef(0);
  const [queuedCast, setQueuedCast] = useState<{
    receipt: FishingReceipt;
    point: ReturnType<FishingAim["target"]> | undefined;
    pointer: boolean;
  } | null>(null);
  const [settledCatch, setSettledCatch] = useState<FishingReceipt | null>(null);
  useEffect(() => {
    if (receipt?.type !== "caught") return;
    const timer = setTimeout(() => setSettledCatch(receipt), CATCH_SHOW_MS);
    return () => clearTimeout(timer);
  }, [receipt]);
  const [recentCatch, setRecentCatch] = useState<Fish | undefined>();
  const [aimStatus, setAimStatus] = useState<AimResult | null>(null);
  const [failed, setFailed] = useState<boolean | "price">(false);
  const [reeling, setReeling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [emptyLine, setEmptyLine] = useState<string | null>(null);
  const pending = useRef(false);
  const latest = useRef<FishingLedger | null>(null);
  const deferredRefresh = useRef<(() => void) | null>(null);
  const requests = useRef({ revision: 0 });
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const pendingReads = requests.current;
    function update(saved: FishingLedger | null) {
      if (pending.current) {
        deferredRefresh.current = () => update(saved);
        return;
      }
      if (!saved) {
        setFailed(true);
        return;
      }
      const previous = latest.current;
      if (saved.tourney) setRoundResult(null);
      if (previous?.cast && saved.cast?.id === previous.cast.id && quietWater(previous.cast) &&
          saved.cast.encounter?.outcome !== "searching" && !saved.cast.dry) {
        protectLine.current = { id: saved.cast.id, until: Date.now() + INPUT_GRACE_MS };
      }
      latest.current = saved;
      setLedger(saved);
      if (!previous || previous.cast?.id !== saved.cast?.id ||
          previous.cast?.encounter?.outcome === "searching" && previous.cast !== saved.cast) {
        setReceipt(previous?.cast && !saved.cast ? { type: "stale" } : null);
        if (site) {
          const rod = restoredRod(saved.cast, site);
          setEmptyLine(rod.encounter?.outcome === "empty" ? saved.cast!.id : null);
          onRod?.(rod);
        }
      } else if (previous.coins !== saved.coins || SPECIES.some((id) => previous.basket[id] !== saved.basket[id])) {
        setReceipt(null);
      }
      setNow(Date.now());
      setFailed(false);
    }
    const unsubscribe = subscribeHarbor(owner, update);
    return () => {
      unsubscribe();
      deferredRefresh.current = null;
      pendingReads.revision++;
      if (site) onRod?.(IDLE_ROD);
    };
  }, [owner, site, onRod]);
  const line = ledger?.cast;
  // Previously saved one-shot misses remain retractable.
  const cast = line?.site === site ? line : null;
  const holdingEmpty = cast?.id === emptyLine;
  const lineBlocksCast = reeling || holdingEmpty || castBlocksNewLine(line, now);
  const otherShore = site && line && line.site !== site && lineBlocksCast ? line.site : null;
  const showReel = Boolean(cast && lineBlocksCast);
  const searching = cast?.encounter?.outcome === "searching" && lineBlocksCast;
  const phase = reeling ? "reeling" : !cast ? "ready" : searching ? "searching" : cast.encounter?.outcome === "stolen" && now >= cast.bite ? "stolen"
    : cast.encounter?.outcome === "empty" && now >= cast.end ? "emptyWater" : now > cast.end ? "late" : cast.dry ? "dry" : now < cast.bite ? "waiting" : "bite";
  const aimReady = Boolean(site && ledger && !failed && !busy && !lineBlocksCast);
  const canAim = aimReady && !guide && !(handheld && toolsOpen);
  // Browsing tools can pause steering or save a setting without ending the selected cast.
  const keepSelection = handheld ? Boolean(site && !lineBlocksCast) : canAim;
  useEffect(() => {
    onAimReadyChange?.(canAim);
    return () => onAimReadyChange?.(false);
  }, [canAim, onAimReadyChange]);
  useEffect(() => {
    if (!keepSelection) return;
    return aim?.current?.clear;
  }, [aim, keepSelection]);
  const round = ledger?.tourney;
  const remaining = round ? Math.max(0, Math.ceil((round.end - now) / 1000)) : 0;
  const roundRunning = remaining > 0;
  useEffect(() => {
    if (!site) return;
    const timer = window.setInterval(() => setNow(Date.now()), roundRunning ? 1000 : 5000);
    return () => window.clearInterval(timer);
  }, [roundRunning, site]);
  const drySettles = cast?.dry && cast.started != null ? (cast.encounter ? cast.end : cast.started + 1800) : 0;
  const approachAt = cast?.encounter && cast.started != null ? cast.started + cast.encounter.notice : 0;
  const visitor = cast?.encounter?.fish ?? cast?.fish;
  const rareApproach = phase === "waiting" && visitor && FISH[visitor].grade >= 3 && now >= approachAt;
  const heardApproach = useRef<string | null>(null);
  useEffect(() => {
    if (!rareApproach || !cast || heardApproach.current === cast.id) return;
    heardApproach.current = cast.id;
    // Never replay an old cue over the decisive signal on resume.
    if (!suspended && !document.hidden && Date.now() < cast.bite - 500) playRareApproach();
  }, [rareApproach, cast, suspended]);
  const boundary = reeling || !line || !lineBlocksCast ? null
    : searching ? (line.recastAfter ?? line.end) + 1
    : now < drySettles ? drySettles
    : holdingEmpty ? null
    : now < approachAt ? approachAt
    : cast && !cast.dry && now < cast.bite ? cast.bite
    : now <= line.end ? line.end + 1
    : (line.recastAfter ?? line.end) + 1;
  useEffect(() => {
    if (boundary === null) return;
    const deadline = boundary;
    let timer: number;
    function tick() {
      const time = Date.now();
      if (time >= deadline) setNow(time);
      else timer = window.setTimeout(tick, deadline - time);
    }
    tick();
    return () => window.clearTimeout(timer);
  }, [boundary]);

  const reelAudio = useRef<ReturnType<typeof createFishingReel> | null>(null);
  const biteAudio = useRef<ReturnType<typeof createFishingBites> | null>(null);
  useEffect(() => {
    if (!site || suspended) return;
    const audio = createFishingReel();
    const bites = createFishingBites();
    reelAudio.current = audio;
    biteAudio.current = bites;
    function stop() {
      audio.stop();
      bites.stop();
    }
    document.addEventListener("visibilitychange", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      stop();
      reelAudio.current = null;
      biteAudio.current = null;
    };
  }, [site, suspended]);

  useEffect(() => {
    if (phase === "bite") biteAudio.current?.play();
  }, [phase, cast?.id]);

  useEffect(() => {
    if (reeling || !cast || cast.dry || !cast.started) return;
    const time = Date.now();
    const timers = (cast.encounter?.taps ?? nibbleOffsets(cast.bite - cast.started))
      .map(offset => cast.bite - offset - time)
      .filter(delay => delay > 0)
      .map(delay => window.setTimeout(() => biteAudio.current?.play(true), delay));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [cast, reeling]);

  // Let the feed serialize scans with manual reels without disabling the reel button.
  useEffect(() => {
    if (!searching || !cast?.target || failed || busy || suspended) return;
    const { site, id, target, bite, end } = cast;
    const stream = site === "stream";
    let timer: number;
    function check() {
      const at = Date.now();
      if (at > end) return;
      if (at < bite || document.hidden) {
        timer = window.setTimeout(check, Math.max(100, bite - at, document.hidden ? 1000 : 0));
        return;
      }
      void fishingTransaction(owner, { type: "search", site, id, at, habitat: fishingHabitat(stream, target),
        localWater: point => isFishingWater(stream, point) }).catch(() => {
        // The shared feed reconciles a lost response or publishes a read failure.
      });
    }
    timer = window.setTimeout(check, Math.max(0, bite - Date.now()));
    return () => window.clearTimeout(timer);
  }, [owner, cast, searching, failed, busy, suspended]);

  async function run(action?: FishingAction) {
    if (pending.current) return;
    const active = ++requests.current.revision;
    pending.current = true;
    setBusy(true);
    const pulling = action?.type === "reel" || action?.type === "retract";
    if (action?.type === "cast" && action.target) {
      // Start the throw on input. A failed or rejected command restores the committed line below.
      onRod?.({ ...IDLE_ROD, lineId: action.id, castAt: action.at, tossAt: action.at,
        target: action.target, dry: true, endAt: Infinity });
    }
    if (pulling && cast) {
      setReeling(true);
      onRod?.({ ...castRod(cast), pendingReelAt: action.at });
    }
    let failedAction: boolean | "price" = false;
    try {
      const change = await fishingTransaction(owner, action);
      if (active !== requests.current.revision) return;
      latest.current = change.ledger;
      setLedger(change.ledger);
      if (action?.type === "cast" && (change.receipt?.type === "cast" || change.receipt?.type === "dry") && change.ledger.cast?.id === action.id) {
        setEmptyLine(change.ledger.cast.encounter?.outcome === "empty" ? action.id : null);
        onGuestFishing?.("cast", action.site);
        onRod?.(castRod(change.ledger.cast, action));
      } else if (
        pulling &&
        cast &&
        !change.ledger.cast &&
        (change.receipt?.type === "caught" || change.receipt?.type === "early" || change.receipt?.type === "late" || change.receipt?.type === "stolen" || change.receipt?.type === "retracted")
      ) {
        const rod = castRod(cast);
        const fish = change.receipt.type === "caught" ? change.receipt.fish : undefined;
        onRod?.({ ...rod, reelAt: action.at, reelInputAt: action.at, caught: !!fish }, fish);
        if (fish) reelAudio.current?.play(rod.sample?.grams ?? FISH[fish].grams);
      } else if (site) {
        onRod?.(restoredRod(change.ledger.cast, site));
      }
      if (action?.type === "cast" && change.receipt?.type !== "stale") setBait(false);
      if (change.receipt?.type === "caught") {
        if (pulling) nextCastAt.current = action.at + INPUT_GRACE_MS;
        onGuestFishing?.("catch", change.receipt.fish);
        setRecentCatch(change.receipt.fish);
      }
      if (round && (change.receipt?.type === "tourneyFinished" || change.receipt?.type === "tourneyReward")) {
        setRoundResult({ count: round.count, coins: change.receipt.type === "tourneyReward" ? change.receipt.coins : undefined });
      }
      setReceipt(change.receipt);
      setNow(Date.now());
      setFailed(false);
    } catch (error) {
      if ((pulling || action?.type === "cast") && active === requests.current.revision && site) onRod?.(restoredRod(cast, site));
      failedAction = isHarborPriceConflict(error) ? "price" : true;
    } finally {
      pending.current = false;
      setReeling(false);
      setBusy(false);
      const refresh = deferredRefresh.current;
      deferredRefresh.current = null;
      refresh?.();
      if (failedAction) setFailed(failedAction);
    }
  }

  const [invalidAim, setInvalidAim] = useState(false);
  function fish(event: MouseEvent | null = null, queued?: NonNullable<typeof queuedCast>) {
    if (!site || guide || (handheld && toolsOpen && !showReel) || suspended || !ledger || busy || failed) return;
    const at = Date.now();
    const active = showReel || holdingEmpty || castBlocksNewLine(line, at);
    if (active && (event || queued || !cast)) return;
    setInvalidAim(false);
    if (cast && active) {
      // Give the player time to see the change from quiet water to an approach.
      // A visible bite is always actionable, even inside the grace period.
      if (phase === "waiting" && protectLine.current?.id === cast.id && at < protectLine.current.until) return;
      if (handheld) setToolsOpen(false);
      if (cast.target) aim?.current?.remember?.(cast.target);
      // Only a visible bite can request a catch. A delayed withdrawal must stay a withdrawal.
      const hook = phase === "bite" && at >= cast.bite && at <= cast.end;
      void run({ type: hook ? "reel" : "retract", site, id: cast.id, at });
    }
    else {
      if (!queued && showingCatch && at < nextCastAt.current) return;
      const point = queued ? queued.point : aim?.current?.target(event);
      if (aim && !point) {
        setInvalidAim(true);
        return;
      }
      // Save the world target before the camera turns back. A queued cast must
      // never reel in a new line or reuse the previous cast's timestamp.
      if (!queued && showingCatch && receipt) {
        setQueuedCast({ receipt, point, pointer: Boolean(event) });
        return;
      }
      const release = point && aim?.current?.hold?.(point, event || queued?.pointer ? "pointer" : undefined);
      if (!release) aim?.current?.clear();
      setAimStatus(null);
      const hunt = Boolean(point);
      void run({ type: "cast", site, id: crypto.randomUUID(), at, waitRoll: Math.random(), fishRoll: Math.random(),
        target: point ?? undefined, habitat: point ? fishingHabitat(site === "stream", point) : undefined, hunt, live: hunt, useBait: bait, localWater: candidate => isFishingWater(site === "stream", candidate) }).finally(() => release?.());
    }
  }
  const flushCast = useEffectEvent((queued: NonNullable<typeof queuedCast>) => {
    setQueuedCast(null);
    if (queued.receipt === receipt && !line && !suspended && !guide && !toolsOpen) fish(null, queued);
  });
  useEffect(() => {
    if (queuedCast && (queuedCast.receipt !== receipt || receipt === settledCatch || line || suspended || guide || toolsOpen)) {
      flushCast(queuedCast);
    }
  }, [queuedCast, receipt, settledCatch, line, suspended, guide, toolsOpen]);
  const keyboard = useEffectEvent((event: KeyboardEvent) => {
    if (suspended || event.defaultPrevented || event.isComposing || guide || !ledger || failed) return;
    const focusedDialog = event.target instanceof Element && event.target.closest('[role="dialog"]');
    if (focusedDialog && !focusedDialog.hasAttribute("data-fishing-panel")) return;
    const code = isAimArrow(event.key) ? event.key : event.code;
    const arrow = isAimArrow(code);
    const reel = !event.repeat && (code === "KeyR" || ((!code || code === "Unidentified") && event.key?.toLowerCase() === "r"));
    if (!arrow && !reel) return;
    // The bait checkbox needs Space and Tab, not arrows or R. Other form fields keep their keys.
    const baitCheck = focusedDialog && event.target instanceof HTMLInputElement && event.target.type === "checkbox";
    const foodShortcut = focusedDialog && reel && event.target instanceof HTMLSelectElement;
    if (shouldIgnoreKey(event) && !((baitCheck || foodShortcut) && !event.metaKey && !event.ctrlKey && !event.altKey)) return;
    if (arrow && canAim && aim?.current) {
      event.preventDefault();
      if (event.repeat) return;
      setInvalidAim(false);
      aim.current.pressArrow(code, setAimStatus);
    } else if (reel) {
      event.preventDefault();
      fish();
    }
  });
  useEffect(() => {
    if (suspended || !canAim) aim?.current?.releaseArrow();
  }, [aim, canAim, suspended]);
  const castFromCanvas = useEffectEvent((event: MouseEvent) => {
    if (!handheld && !suspended && aim && isFishingCanvas(event.target)) fish(event);
  });
  const previewFromCanvas = useEffectEvent((event: PointerEvent) => {
    if (!handheld && canAim && aim?.current && event.pointerType !== "touch" && isFishingCanvas(event.target)) {
      setAimStatus(null);
      aim.current.preview(event);
    }
  });
  const leaveCanvas = useEffectEvent((event: PointerEvent) => {
    if (isFishingCanvas(event.target)) aim?.current?.leave();
  });
  useEffect(() => {
    if (!site) return;
    const key = (event: KeyboardEvent) => keyboard(event);
    const release = (event: KeyboardEvent) => {
      const code = isAimArrow(event.key) ? event.key : event.code;
      if (isAimArrow(code)) aim?.current?.releaseArrow(code);
    };
    const releaseAll = () => aim?.current?.releaseArrow();
    const click = (event: MouseEvent) => castFromCanvas(event);
    const preview = (event: PointerEvent) => previewFromCanvas(event);
    const leave = (event: PointerEvent) => leaveCanvas(event);
    // Aim arrows belong to the dock first. The world's movement listener skips prevented events.
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", release, true);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", releaseAll);
    window.addEventListener("click", click);
    window.addEventListener("pointermove", preview, { passive: true });
    window.addEventListener("pointerout", leave);
    return () => {
      releaseAll();
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", release, true);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", releaseAll);
      window.removeEventListener("click", click);
      window.removeEventListener("pointermove", preview);
      window.removeEventListener("pointerout", leave);
    };
  }, [site, aim]);
  const caught = receipt?.type === "caught" ? receipt.fish : null;
  const showingCatch = Boolean(caught && !line && receipt !== settledCatch);
  const sold = receipt?.type === "sold" ? receipt.coins : null;
  const stock = ledger ? SPECIES.reduce((sum, id) => sum + ledger.basket[id], 0) : 0;
  const value = ledger ? basketValue(ledger) : 0;
  const siteTitle = (value: FishingSite) => value === "stream" ? (kind === "hallSpringFishing" ? "springPier" : "streamPier") : value === "front" ? "frontPier" : "pier";
  const title = site ? siteTitle(site) : kind === "neonFishmonger" ? "market" : "tackle";
  const walletLimit = () => wallet.rich("limit", { money: () => <NoteAmount amount={1_000_000_000} /> });
  function fishingStatus() {
    if (reeling) return t("reeling");
    if (invalidAim) return t("invalidAim");
    if (caught && !line) return t("caught", { fish: t(caught) });
    if (otherShore) return t("lineAtOtherPier", { pier: t(siteTitle(otherShore)) });
    if (!cast && (line || receipt?.type === "stale")) return t("lineEnded");
    if (phase === "stolen" || receipt?.type === "stolen") return t("stolen");
    if (cast?.encounter?.outcome === "searching") {
      if (!searching) return t("lineEnded");
      if (cast.encounter.frightened?.length) return t("scared");
      if (quietWater(cast)) {
        return t(kind === "hallStreamFishing" ? "quietCreek" : "quietWater");
      }
      return t("watchFloat");
    }
    if (phase === "emptyWater") return t(holdingEmpty ? handheld ? "dryTouch" : "dryWater" : "emptyWater");
    if (phase === "dry") return t(now < drySettles ? "watchFloat" : handheld ? "dryTouch" : "dryWater");
    if (receipt?.type === "retracted") return t("lineRetracted");
    if (receipt?.type === "walletFull") return walletLimit();
    if (phase === "waiting" && now < approachAt) return t("waitForBite");
    if (rareApproach) return t("rareApproach");
    if (phase === "waiting") return t(handheld ? "waiting" : "nibbleHint");
    if (phase === "bite") return t("bite");
    if (phase === "late" || receipt?.type === "late") return t("late");
    if (receipt?.type === "early") return t("early");
    return t(handheld ? "startAimTouch" : "startAim");
  }

  const localGuide = site && ledger && (
    <div id={guideId} hidden={!guide} className={journal.species}>
      {guide && <FishGuide site={site} spring={kind === "hallSpringFishing"} ledger={ledger} initialFish={recentCatch}
        onDonate={(fish) => void run({ type: "donateFish", item: fish })}
        onModel={(fish) => void run({ type: "makeFishModel", item: fish })}
        busy={busy} now={worldNow(now)} />}
    </div>
  );
  const rigControls = ledger && (
    <>
      {aim && !lineBlocksCast && <FishingFoodSelect owner={owner} food={ledger.food} disabled={busy} />}
      {aim && !lineBlocksCast && ledger.bait > 0 && (
        <label className={journal.bait}>
          <input type="checkbox" checked={bait} disabled={!ledger.bait || busy}
            onChange={(event) => setBait(event.currentTarget.checked)} />
          {t("baitArm", { count: ledger.bait })}
        </label>
      )}
    </>
  );
  const roundTimer = round && t("tourneyTimer", { seconds: remaining, count: round.count, site: t(siteTitle(round.site)) });
  const reward = roundResult?.coins;
  const score = !round && roundResult && (
    <p aria-live="polite" className={handheld ? journal.readout : journal.hint}>
      {!member ? wallet("practiceFinished", { count: roundResult.count })
        : reward === undefined ? t("tourneyFinished", { count: roundResult.count })
        : t.rich("tourneyReward", { count: roundResult.count, money: () => <NoteAmount amount={reward} /> })}
    </p>
  );
  const shoreControls = site && ledger && (
    <div className={journal.controls}>
      {!guide && (round ? (
        (!handheld || !remaining) && <div className={cn(journal.hint, "self-center")}>
          {!handheld && <p>{roundTimer}</p>}
          {!remaining && <button className={journal.secondary} type="button" disabled={busy}
            onClick={() => void run({ type: "claimTourney", at: Date.now() })}>{t("tourneyClaim")}</button>}
        </div>
      ) : (
        <button className={journal.secondary} type="button" disabled={busy || lineBlocksCast}
          onClick={() => void run({ type: "startTourney", site, at: Date.now() })}><Timer size={14} aria-hidden />{t("tourneyStart")}</button>
      ))}
      <button
        type="button"
        aria-expanded={guide}
        aria-controls={guideId}
        disabled={busy || (!guide && (phase === "bite" || phase === "waiting" || phase === "searching" || phase === "dry"))}
        onClick={() => {
          setAimStatus(null);
          setInvalidAim(false);
          setGuide((open) => !open);
        }}
        className={journal.secondary}
      >
        <BookOpen size={14} aria-hidden />
        {t(guide ? "backToFishing" : "guide")}
      </button>
    </div>
  );

  const actionLabel = t(showReel ? "reel" : queuedCast ? "castQueued" : "cast");
  const aimStick = useCallback((x: number, z: number) => {
    const api = aim?.current;
    if (!api) return;
    if (x || z) setInvalidAim(false);
    for (const [key, [dx, dz]] of Object.entries(AIM_ARROWS)) {
      const arrow = key as AimArrow;
      const amount = x * dx + z * dz;
      if (amount > .035) api.pressArrow(arrow, setAimStatus, amount);
      else api.releaseArrow(arrow);
    }
  }, [aim]);

  if (handheld && site) {
    function toggleTools() {
      if (toolsOpen) {
        const api = aim?.current;
        const status = api?.target(null) ? "valid" : "invalid";
        setAimStatus(api && aimReady ? status : null);
        setInvalidAim(false);
      }
      setGuide(false);
      setToolsOpen(!toolsOpen);
    }
    const button = journal.touchButton;
    return (
      <div role="group" aria-label={t(title)} data-fishing-controls>
        {!suspended && canAim && aim && <TouchStick aiming onMove={aimStick} />}
        <div className="absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(.75rem+env(safe-area-inset-right))] flex max-w-[calc(100%-9rem-env(safe-area-inset-left)-env(safe-area-inset-right))] flex-col items-end gap-2">
          {toolsOpen && ledger && (
            <div className={cn(menu.surface, journal.tools)}>
              {localGuide}
              {!guide && rigControls}
              {shoreControls}
            </div>
          )}
          {roundTimer && <p role="timer" className={journal.readout}>{roundTimer}</p>}
          {score}
          {(!toolsOpen || showReel) && <p role="status" data-phase={caught && !line ? "caught" : phase}
            className={journal.readout}>
            {failed ? t("error") : !ledger ? t("loading") : aimStatus === "invalid" && canAim ? t("aimInvalid") : fishingStatus()}
          </p>}
          <div className={cn(menu.surface, journal.touchActions)}>
            <button {...secondaryTouchButton} type="button" className={button} aria-label={t("stowRod")} onClick={onClose}>
              <X aria-hidden size={18} />
            </button>
            <button {...secondaryTouchButton} type="button" className={button} aria-expanded={toolsOpen} aria-label={t("fishingTools")}
              onClick={toggleTools}>
              <BookOpen aria-hidden size={18} />
            </button>
            {failed ? <button {...secondaryTouchButton} type="button" className={button} disabled={busy} onClick={() => void run()}>{t("retry")}</button> :
              <button {...secondaryTouchButton} type="button" className={button} data-bite={phase === "bite"} disabled={!ledger || busy || Boolean(otherShore) || (toolsOpen && !showReel)}
                onClick={() => fish()}>
                {actionLabel}
              </button>}
          </div>
        </div>
      </div>
    );
  }
  const docked = Boolean(site && !guide);
  return (
    <Dialog
      open
      modal={!docked}
      disablePointerDismissal={docked}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        data-fishing-panel=""
        data-waterside={site ? "" : undefined}
        aria-keyshortcuts={canAim && aim ? "ArrowUp ArrowDown ArrowLeft ArrowRight" : undefined}
        showCloseButton={false}
        initialFocus={closeButton}
        backdropClassName={docked ? "pointer-events-none bg-transparent supports-backdrop-filter:backdrop-blur-none" : site ? "bg-black/45 supports-backdrop-filter:backdrop-blur-none" : "bg-[#142b29]/50"}
        className={cn(
          "max-h-[90dvh] gap-0 overflow-y-auto overscroll-contain p-0 sm:max-w-[25rem]",
          site ? [menu.surface, guide && journal.guide] : "rounded-xl border border-[#708581] bg-[#182932] text-[#f2eddf] shadow-2xl",
          docked && [journal.dock, "top-auto bottom-[max(.75rem,env(safe-area-inset-bottom))] translate-y-0 max-sm:max-w-[calc(100%-1rem)] sm:right-4 sm:left-auto sm:translate-x-0 sm:max-w-[19rem]"],
        )}
      >
        <div className={cn("flex items-center justify-between gap-3 px-3.5", site ? journal.heading : "border-b border-[#52696f] bg-[#263c43] py-3")}>
          <DialogTitle className={site ? journal.title : "min-w-0 text-lg font-extrabold tracking-tight text-[#ffdfaa]"}>
            {site && <FishingRod aria-hidden size={19} strokeWidth={1.6} />}
            {t(title)}
          </DialogTitle>
          <DialogClose
            ref={closeButton}
            aria-label={t("close")}
            className={cn("shrink-0", site ? menu.close : "grid size-10 place-items-center rounded-md border border-[#718782] hover:bg-[#3d5559] focus-visible:outline-2 focus-visible:outline-[#a4e7de]")}
          >
            <X aria-hidden size={18} />
          </DialogClose>
        </div>
        <div className={docked ? "grid gap-2 px-3 py-2.5" : site ? journal.guideBody : "grid gap-3 p-4"}>
          <DialogDescription className={docked ? "sr-only" : site ? journal.hint : "text-sm leading-relaxed text-[#d8e0d8]"}>
            {t(site ? "pierHint" : kind === "neonFishmonger" ? "marketHint" : "tackleHint")}
          </DialogDescription>
          {failed ? (
            <div className="grid gap-3">
              <p role="alert">{failed === "price" ? wallet("priceChanged") : t("error")}</p>
              <button type="button" className={site ? journal.primary : primary} disabled={busy} onClick={() => void run()}>
                {t("retry")}
              </button>
            </div>
          ) : !ledger ? (
            <p role="status">{t("loading")}</p>
          ) : (
            <>
              {site ? (
                <>
                  {localGuide}
                  {!guide && (
                    <>
                      {caught && !line && !showingCatch ? <div className={journal.catchMount}><FishSpecimen fish={caught} record={ledger.records?.[caught]} /></div> : null}
                      <div className={showingCatch ? "sr-only" : journal.status} data-phase={caught && !line ? "caught" : phase} role="status">
                        <FloatStamp submerged={phase === "bite"} />
                        <strong>{fishingStatus()}</strong>
                      </div>
                      <button type="button" className={journal.primary} data-bite={phase === "bite"} disabled={busy || Boolean(otherShore)} onClick={() => fish()} aria-keyshortcuts="R">
                        {actionLabel}
                        <kbd aria-hidden>R</kbd>
                      </button>
                      {aim && !lineBlocksCast && !showingCatch && (
                        <>
                          <p className={cn(journal.hint, journal.aimLegend)}>
                            <strong className={journal.keyBadge}>{t("aimKeyboard")}</strong>
                            <span className={journal.keyHint}>{t("aimHint")}</span>
                            <span className={journal.touchHint}>{t("aimTouchHint")}</span>
                          </p>
                          <span aria-live="polite" className="sr-only">
                            {canAim && aimStatus ? t(aimStatus === "valid" ? "aimValid" : "aimInvalid") : ""}
                          </span>
                        </>
                      )}
                      {!showingCatch && rigControls}
                      {!showingCatch && <div className={journal.details}>
                        <span>{worldTime(worldNow(now))} · {t(daytimeFishing(worldNow(now)) ? "periodDay" : "periodNight")} · {t(`weather.${weatherAt(worldNow(now))}`)}</span>
                        <span>{t("basket", { count: stock })}</span>
                        <span>{t(ledger.upgraded ? "brassRig" : "standardRig")}</span>
                      </div>}
                    </>
                  )}
                  {!guide && score}
                  {(!showingCatch || guide) && shoreControls}
                </>
              ) : kind === "neonFishmonger" ? (
                <>
                  {stock ? (
                    <ul className={plate + " max-h-[35dvh] divide-y divide-[#455e66] overflow-y-auto"}>
                      {SPECIES.filter((id) => ledger.basket[id] > 0).map((id) => (
                        <li key={id} className="flex min-h-12 items-center justify-between gap-2 px-2.5 text-sm">
                          <span className="flex items-center gap-1 font-semibold">
                            <FishPlate fish={id} className="block h-10 w-16 shrink-0" />
                            {t(id)}
                          </span>
                          <span className="text-right text-[#cfdbd5]">
                            {t.rich("stockPrice", { count: ledger.basket[id], money: () => <NoteAmount amount={FISH[id].price} /> })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-2 text-sm text-[#d8e0d8]">{t("emptyCatch")}</p>
                  )}
                  <button
                    type="button"
                    className={primary}
                    disabled={!member || busy || !value}
                    onClick={() => void run({ type: "sell" })}
                  >
                    {value ? t.rich("sell", { money: () => <NoteAmount amount={value} /> }) : t("empty")}
                  </button>
                  <p role="status" className="text-sm text-[#e6d4a4]">
                    {member && (receipt?.type === "walletFull" ? walletLimit() : sold !== null ? t.rich("sold", { money: () => <NoteAmount amount={sold} /> }) : <NoteBalance amount={ledger.coins} />)}
                  </p>
                </>
              ) : (
                <>
                  <div className={plate + " flex items-center gap-3 p-3"}>
                    <div className="grid h-16 place-items-center rounded-md border border-[#63777c] bg-[#32474c]">
                      <FishingArt scene="reel" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[#ffe1a3]">{t("reelName")}</h3>
                      <p className="mt-1 text-sm text-[#d3dfd7]">
                        {t("upgradeEffect", {
                          seconds: (REEL_WINDOW.upgraded - REEL_WINDOW.standard) / 1000,
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-between gap-2 text-sm">
                    {member ? <NoteBalance amount={ledger.coins} /> : null}
                    <span>{t.rich("price", { money: () => <NoteAmount amount={REEL_PRICE} /> })}</span>
                  </div>
                  <button
                    type="button"
                    className={primary}
                    disabled={!member || busy || ledger.upgraded || ledger.coins < REEL_PRICE}
                    onClick={() => void run({ type: "upgrade" })}
                  >
                    {t(ledger.upgraded ? "equipped" : "buy")}
                  </button>
                  {(["pack", "bulk"] as const).map(item => {
                    const offer = BAIT_OFFERS[item];
                    return <button key={item} type="button" className={primary} disabled={!member || busy || ledger.coins < offer.price}
                      onClick={() => void run({ type: "buyBait", item })}>
                      {t.rich("baitBuy", { pack: offer.quantity, money: () => <NoteAmount amount={offer.price} /> })}
                    </button>;
                  })}
                  <p role="status" className="text-sm text-[#e6d4a4]">{t("baitCount", { count: ledger.bait })}</p>
                  <p role="status" className="text-sm text-[#e6d4a4]">
                    {ledger.upgraded
                      ? t("upgradeOwned")
                      : member && ledger.coins < REEL_PRICE
                        ? t.rich("short", { money: () => <NoteAmount amount={REEL_PRICE - ledger.coins} /> })
                        : null}
                  </p>
                </>
              )}
            </>
          )}
        </div>
        <p className={docked ? "sr-only" : site ? cn(journal.hint, journal.account) : "border-t border-[#42565c] px-4 py-2.5 text-xs text-[#c1cfca]"}>
          {member ? wallet("account") : site ? wallet("practice") : <>{wallet("guestTrade")} <Link className="font-bold underline" href={ROUTES.LOGIN}>{wallet("signIn")}</Link></>}
        </p>
      </DialogContent>
    </Dialog>
  );
}
