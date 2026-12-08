"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { IDLE_ROD, nibbleOffsets, type RodAction } from "@/entities/character";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { shouldIgnoreKey } from "@/shared/lib/dom/should-ignore-key";
import {
  BAIT_PRICE,
  BAIT_PACK,
  basketValue,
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
import { isFishingWater } from "../../engine/hall-shore";
import { fishingTransaction, subscribeHarbor } from "../../lib/neon-fishing-store";
import type { RefObject } from "react";
import type { MarketStop } from "../../engine/neon-stops";
import { FishGuide } from "./fish-guide";
import { FishPlate, FishSpecimen } from "./specimen-view";
import { playFishingBite } from "../../audio/fishing-bite";
import { FishingArt } from "./art";
import { isAimArrow, type AimResult, type FishingAim } from "./aim";

type PanelProps = {
  kind: MarketStop;
  owner: string;
  onClose: () => void;
  onMovementChange?: (enabled: boolean) => void;
  aim?: RefObject<FishingAim | null>;
  onRod?: (action: RodAction, fish?: Fish) => void;
};
const primary =
  "min-h-11 w-full rounded-lg border border-[#e7ca8a] bg-[#f4d792] px-4 font-bold text-[#24313c] hover:bg-[#ffe7b4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9be5df] disabled:cursor-default disabled:border-[#506169] disabled:bg-[#364850] disabled:text-[#ced8d3]";
const plate = "rounded-lg border border-[#52696f] bg-[#20333c]";

function isFishingCanvas(target: EventTarget | null) {
  return target instanceof HTMLCanvasElement && target.closest("[data-fishing-world]") !== null;
}

function castRod(cast: FishingCast, fallback?: Extract<FishingAction, { type: "cast" }>): RodAction {
  const fish = cast.fish ?? (cast.school == null ? undefined
    : cast.shadow ? shadowSpecies(cast.site, shadowCell(cast.shadow), cast.school)
      : cast.lure && cast.target ? baitSpecies(cast.site, cast.target, cast.school) : undefined);
  return { ...IDLE_ROD, castAt: cast.started ?? fallback?.at ?? cast.bite - 4000,
    target: cast.target ?? fallback?.target, dry: cast.dry, lure: cast.lure ?? undefined,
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

function FishingPanelContent({ kind, owner, onClose, onRod, aim, onMovementChange }: PanelProps) {
  const t = useTranslations("neonFishing");
  const accountCopy = useTranslations("tailor");
  const [ledger, setLedger] = useState<FishingLedger | null>(null);
  const site: FishingSite | null = kind === "hallStreamFishing" ? "stream" : kind === "hallFrontFishing" ? "front" : kind === "hallFishing" ? "north" : null;
  const [bait, setBait] = useState(false);
  const [guide, setGuide] = useState(false);
  const [receipt, setReceipt] = useState<FishingReceipt | null>(null);
  const [recentCatch, setRecentCatch] = useState<Fish | undefined>();
  const [aimStatus, setAimStatus] = useState<AimResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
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
      latest.current = saved;
      setLedger(saved);
      if (!previous || previous.cast?.id !== saved.cast?.id) {
        setReceipt(previous?.cast && !saved.cast ? { type: "stale" } : null);
        if (site) onRod?.(restoredRod(saved.cast, site));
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
  const cast = line?.site === site ? line : null;
  const otherShore = site && line && line.site !== site && now <= line.end ? line.site : null;
  const phase = !cast ? "ready" : now > cast.end ? "late" : cast.dry ? "dry" : now < cast.bite ? "waiting" : "bite";
  const canReposition = Boolean(site && !guide && ledger && !failed && !busy && !otherShore && !cast);
  useEffect(() => {
    onMovementChange?.(canReposition);
    return () => onMovementChange?.(false);
  }, [canReposition, onMovementChange]);
  useEffect(() => {
    if (!canReposition) return;
    return aim?.current?.clear;
  }, [aim, canReposition]);
  const round = ledger?.tourney;
  const remaining = round ? Math.max(0, Math.ceil((round.end - now) / 1000)) : 0;
  const roundRunning = remaining > 0;
  useEffect(() => {
    if (!site) return;
    const timer = window.setInterval(() => setNow(Date.now()), roundRunning ? 1000 : 30_000);
    return () => window.clearInterval(timer);
  }, [roundRunning, site]);
  const drySettles = cast?.dry && cast.started != null ? cast.started + 1800 : 0;
  const boundary = !line || now > line.end ? null
    : now < drySettles ? drySettles
    : cast && !cast.dry && now < cast.bite ? cast.bite
    : line.end + 1;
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

  useEffect(() => {
    if (phase === "bite") playFishingBite();
  }, [phase, cast?.id]);

  useEffect(() => {
    if (!cast || cast.dry || !cast.started) return;
    const time = Date.now();
    const timers = nibbleOffsets(cast.bite - cast.started)
      .map(offset => cast.bite - offset - time)
      .filter(delay => delay > 0)
      .map(delay => window.setTimeout(() => playFishingBite(true), delay));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [cast]);

  async function run(action?: FishingAction) {
    if (pending.current) return;
    const active = ++requests.current.revision;
    pending.current = true;
    setBusy(true);
    let failedAction = false;
    try {
      const change = await fishingTransaction(owner, action);
      if (active !== requests.current.revision) return;
      latest.current = change.ledger;
      setLedger(change.ledger);
      if (action?.type === "cast" && (change.receipt?.type === "cast" || change.receipt?.type === "dry") && change.ledger.cast?.id === action.id) {
        onRod?.(castRod(change.ledger.cast, action));
      } else if (
        action?.type === "reel" &&
        cast &&
        !change.ledger.cast &&
        (change.receipt?.type === "caught" || change.receipt?.type === "early" || change.receipt?.type === "late" || change.receipt?.type === "retracted")
      ) {
        onRod?.(
          {
            ...castRod(cast),
            reelAt: action.at,
            caught: change.receipt.type === "caught",
          },
          change.receipt.type === "caught" ? change.receipt.fish : undefined,
        );
      } else if (site) {
        onRod?.(restoredRod(change.ledger.cast, site));
      }
      if (action?.type === "cast" && change.receipt?.type !== "stale") setBait(false);
      if (change.receipt?.type === "caught") setRecentCatch(change.receipt.fish);
      setReceipt(change.receipt);
      setNow(Date.now());
      setFailed(false);
    } catch {
      failedAction = true;
    } finally {
      pending.current = false;
      setBusy(false);
      const refresh = deferredRefresh.current;
      deferredRefresh.current = null;
      refresh?.();
      if (failedAction) setFailed(true);
    }
  }

  const [invalidAim, setInvalidAim] = useState(false);
  function fish(event: MouseEvent | null = null) {
    if (!site || guide || !ledger || busy || failed || otherShore) return;
    if (event && cast && phase !== "late") return;
    setInvalidAim(false);
    const at = Date.now();
    if (cast && (phase !== "late" || !event)) void run({ type: "reel", site, id: cast.id, at });
    else {
      const point = aim?.current?.target(event);
      if (aim && !point) {
        setInvalidAim(true);
        return;
      }
      const release = point && aim?.current?.hold?.(point);
      if (!release) aim?.current?.clear();
      setAimStatus(null);
      const hunt = Boolean(point);
      void run({ type: "cast", site, id: crypto.randomUUID(), at, waitRoll: Math.random(), fishRoll: Math.random(),
        target: point ?? undefined, hunt, useBait: bait, localWater: candidate => isFishingWater(site === "stream", candidate) }).finally(() => release?.());
    }
  }
  const keyboard = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || shouldIgnoreKey(event) || guide || !ledger || failed) return;
    const focusedDialog = event.target instanceof Element && event.target.closest('[role="dialog"]');
    if (focusedDialog && !focusedDialog.hasAttribute("data-fishing-panel")) return;
    if (isAimArrow(event.code) && canReposition && aim?.current) {
      event.preventDefault();
      setInvalidAim(false);
      setAimStatus(aim.current.steer(event.code));
    } else if (event.code === "KeyR" && !event.repeat) {
      event.preventDefault();
      fish();
    }
  });
  const castFromCanvas = useEffectEvent((event: MouseEvent) => {
    if (aim && isFishingCanvas(event.target)) fish(event);
  });
  const previewFromCanvas = useEffectEvent((event: PointerEvent) => {
    if (canReposition && aim?.current && event.pointerType !== "touch" && isFishingCanvas(event.target)) {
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
    const click = (event: MouseEvent) => castFromCanvas(event);
    const preview = (event: PointerEvent) => previewFromCanvas(event);
    const leave = (event: PointerEvent) => leaveCanvas(event);
    // Aim arrows belong to the dock first. The world's movement listener skips prevented events.
    window.addEventListener("keydown", key, true);
    window.addEventListener("click", click);
    window.addEventListener("pointermove", preview, { passive: true });
    window.addEventListener("pointerout", leave);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("click", click);
      window.removeEventListener("pointermove", preview);
      window.removeEventListener("pointerout", leave);
    };
  }, [site]);
  const caught = receipt?.type === "caught" ? receipt.fish : null;
  const sold = receipt?.type === "sold" ? receipt.coins : null;
  const stock = ledger ? SPECIES.reduce((sum, id) => sum + ledger.basket[id], 0) : 0;
  const value = ledger ? basketValue(ledger) : 0;
  const siteTitle = (value: FishingSite) => value === "stream" ? "streamPier" : value === "front" ? "frontPier" : "pier";
  const title = site ? siteTitle(site) : kind === "neonFishmonger" ? "market" : "tackle";
  function fishingStatus() {
    if (invalidAim) return t("invalidAim");
    if (otherShore) return t("lineAtOtherPier", { pier: t(siteTitle(otherShore)) });
    if (!cast && (line || receipt?.type === "stale")) return t("lineEnded");
    if (phase === "dry") return t(now < drySettles ? "watchFloat" : "dryWater");
    if (receipt?.type === "retracted") return t("lineRetracted");
    if (receipt?.type === "tourneyReward") return t("tourneyReward", { coins: receipt.coins });
    if (receipt?.type === "tourneyFinished") return t("tourneyFinished");
    if (phase === "waiting") return t("nibbleHint");
    if (phase === "bite") return t("bite");
    if (phase === "late" || receipt?.type === "late") return t("late");
    if (receipt?.type === "early") return t("early");
    if (caught) return t("caught", { fish: t(caught) });
    return t("ready");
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
        showCloseButton={false}
        initialFocus={closeButton}
        backdropClassName={docked ? "pointer-events-none bg-transparent supports-backdrop-filter:backdrop-blur-none" : "bg-[#0a1220]/60"}
        className={
          "max-h-[90dvh] gap-0 overflow-y-auto overscroll-contain rounded-xl border border-[#708581] bg-[#182932] p-0 text-[#f2eddf] shadow-2xl sm:max-w-[25rem] " +
          (docked
            ? "top-auto bottom-[max(.45rem,env(safe-area-inset-bottom))] translate-y-0 max-sm:max-w-[calc(100%-1rem)] sm:right-4 sm:left-auto sm:translate-x-0 sm:max-w-[19rem]"
            : "")
        }
      >
        <div
          className={
            "flex items-center justify-between gap-4 border-b border-[#52696f] bg-[#263c43] px-3 " +
            (docked ? "py-0.5" : "py-3")
          }
        >
          <DialogTitle className="text-lg font-bold tracking-tight text-[#ffdfaa]">{t(title)}</DialogTitle>
          <DialogClose
            ref={closeButton}
            aria-label={t("close")}
            className="grid size-10 shrink-0 place-items-center rounded-md border border-[#718782] hover:bg-[#3d5559] focus-visible:outline-2 focus-visible:outline-[#a4e7de]"
          >
            <X aria-hidden size={18} />
          </DialogClose>
        </div>
        <div className={docked ? "grid gap-1.5 px-3 py-2" : "grid gap-3 p-4"}>
          <DialogDescription className={docked ? "sr-only" : "text-sm leading-relaxed text-[#d8e0d8]"}>
            {t(site ? "pierHint" : kind === "neonFishmonger" ? "marketHint" : "tackleHint")}
          </DialogDescription>
          {failed ? (
            <div className="grid gap-3">
              <p role="alert">{t("error")}</p>
              <button type="button" className={primary} disabled={busy} onClick={() => void run()}>
                {t("retry")}
              </button>
            </div>
          ) : !ledger ? (
            <p role="status">{t("loading")}</p>
          ) : (
            <>
              {site ? (
                <>
                  {guide ? (
                    <FishGuide site={site} ledger={ledger} initialFish={recentCatch}
                      onDonate={(fish) => void run({ type: "donateFish", item: fish })}
                      onModel={(fish) => void run({ type: "makeFishModel", item: fish })}
                      busy={busy} now={now} />
                  ) : (
                    <>
                      <div className={plate + " overflow-hidden"}>
                        {caught && !line ? <FishSpecimen fish={caught} /> : null}
                        <div className="flex min-h-11 items-center border-t border-[#516c72] px-3 py-2" role="status">
                          <strong className={phase === "bite" ? "text-[#ffe199]" : "text-[#f1efe3]"}>
                            {fishingStatus()}
                          </strong>
                        </div>
                      </div>
                      <button type="button" className={primary} disabled={busy || Boolean(otherShore)} onClick={() => fish()} aria-keyshortcuts="R">
                        {t(cast ? "reel" : "cast")}
                        <kbd aria-hidden className="ms-2 rounded border border-current px-1 text-xs">R</kbd>
                      </button>
                      {aim && !cast && !otherShore && (
                        <>
                          <p className="text-xs text-[#d1ded8]">{t("aimHint")}</p>
                          <span aria-live="polite" className="sr-only">
                            {canReposition && aimStatus ? t(aimStatus === "valid" ? "aimValid" : "aimInvalid") : ""}
                          </span>
                        </>
                      )}
                      {aim && !cast && !otherShore && (
                        <label className="flex min-h-8 items-center gap-2 text-xs text-[#d1ded8]">
                          <input type="checkbox" checked={bait} disabled={!ledger.bait || busy}
                            onChange={(event) => setBait(event.currentTarget.checked)} className="accent-[#f4d792]" />
                          {t("baitArm", { count: ledger.bait })}
                        </label>
                      )}
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-[#d1ded8]">
                        <span>{t(daytimeFishing(now) ? "periodDay" : "periodNight")}</span>
                        <span>{t("basket", { count: stock })}</span>
                        <span>{t(ledger.upgraded ? "brassRig" : "standardRig")}</span>
                      </div>
                    </>
                  )}
                  {!guide && (round ? (
                    <div className="flex min-h-9 items-center justify-between gap-2 text-xs text-[#efdca1]">
                      <span>{t("tourneyTimer", { seconds: remaining, count: round.count, site: t(siteTitle(round.site)) })}</span>
                      {!remaining && <button className="underline" type="button" disabled={busy}
                        onClick={() => void run({ type: "claimTourney", at: Date.now() })}>{t("tourneyClaim")}</button>}
                    </div>
                  ) : (
                    <button className="min-h-8 text-xs text-[#e6d4a4] underline disabled:opacity-45" type="button" disabled={busy || Boolean(cast && phase !== "late") || Boolean(otherShore)}
                      onClick={() => void run({ type: "startTourney", site, at: Date.now() })}>{t("tourneyStart")}</button>
                  ))}
                  <button
                    type="button"
                    aria-expanded={guide}
                    disabled={busy || (!guide && (phase === "bite" || phase === "waiting" || phase === "dry"))}
                    onClick={() => {
                      setAimStatus(null);
                      setInvalidAim(false);
                      setGuide((open) => !open);
                    }}
                    className="min-h-11 rounded-lg border border-[#66808a] bg-[#20353f] px-3 text-sm font-semibold text-[#e1eae7] hover:bg-[#2d4752] focus-visible:outline-2 focus-visible:outline-[#a9e5d6] disabled:opacity-50"
                  >
                    {t(guide ? "backToFishing" : "guide")}
                  </button>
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
                            {t("stockPrice", { count: ledger.basket[id], price: FISH[id].price })}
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
                    disabled={busy || !value}
                    onClick={() => void run({ type: "sell" })}
                  >
                    {value ? t("sell", { coins: value }) : t("empty")}
                  </button>
                  <p role="status" className="text-sm text-[#e6d4a4]">
                    {sold !== null ? t("sold", { coins: sold }) : t("balance", { coins: ledger.coins })}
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
                          before: REEL_WINDOW.standard / 1000,
                          after: REEL_WINDOW.upgraded / 1000,
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-between gap-2 text-sm">
                    <span>{t("balance", { coins: ledger.coins })}</span>
                    <span>{t("price", { coins: REEL_PRICE })}</span>
                  </div>
                  <button
                    type="button"
                    className={primary}
                    disabled={busy || ledger.upgraded || ledger.coins < REEL_PRICE}
                    onClick={() => void run({ type: "upgrade" })}
                  >
                    {t(ledger.upgraded ? "equipped" : "buy")}
                  </button>
                  <button type="button" className={primary} disabled={busy || ledger.coins < BAIT_PRICE}
                    onClick={() => void run({ type: "buyBait" })}>{t("baitBuy", { pack: BAIT_PACK, price: BAIT_PRICE })}</button>
                  <p role="status" className="text-sm text-[#e6d4a4]">{t("baitCount", { count: ledger.bait })}</p>
                  <p role="status" className="text-sm text-[#e6d4a4]">
                    {ledger.upgraded
                      ? t("upgradeOwned")
                      : ledger.coins < REEL_PRICE
                        ? t("short", { coins: REEL_PRICE - ledger.coins })
                        : null}
                  </p>
                </>
              )}
            </>
          )}
        </div>
        <p className={docked ? "sr-only" : "border-t border-[#42565c] px-4 py-2.5 text-xs text-[#c1cfca]"}>
          {t("local")}
        </p>
        {ledger?.deviceOnly && <p className="px-3 text-xs">{accountCopy("deviceOnly")}</p>}
      </DialogContent>
    </Dialog>
  );
}
