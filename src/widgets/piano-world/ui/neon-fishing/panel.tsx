"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { IDLE_ROD, type RodAction } from "@/entities/character";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import {
  basketValue,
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
import { fishingTransaction, subscribeHarbor } from "../../lib/neon-fishing-store";
import type { MarketStop } from "../../engine/neon-stops";
import { FishGuide } from "./fish-guide";
import { FishPlate, FishSpecimen } from "./specimen-view";
import { FishingArt } from "./art";

type PanelProps = {
  kind: MarketStop;
  owner: string;
  onClose: () => void;
  onRod?: (action: RodAction, fish?: Fish) => void;
};
const primary =
  "min-h-11 w-full rounded-lg border border-[#e7ca8a] bg-[#f4d792] px-4 font-bold text-[#24313c] hover:bg-[#ffe7b4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9be5df] disabled:cursor-default disabled:border-[#506169] disabled:bg-[#364850] disabled:text-[#ced8d3]";
const plate = "rounded-lg border border-[#52696f] bg-[#20333c]";

function restoredRod(cast: FishingCast | null, site: FishingSite): RodAction {
  return cast?.site === site && cast.end >= Date.now()
    ? { ...IDLE_ROD, castAt: cast.bite - 4000, biteAt: cast.bite, endAt: cast.end }
    : IDLE_ROD;
}

export function NeonFishingPanel(props: PanelProps) {
  return <FishingPanelContent key={JSON.stringify([props.owner, props.kind])} {...props} />;
}

function FishingPanelContent({ kind, owner, onClose, onRod }: PanelProps) {
  const t = useTranslations("neonFishing");
  const accountCopy = useTranslations("tailor");
  const [ledger, setLedger] = useState<FishingLedger | null>(null);
  const site: FishingSite | null = kind === "hallFrontFishing" ? "front" : kind === "hallFishing" ? "north" : null;
  const [guide, setGuide] = useState(false);
  const [receipt, setReceipt] = useState<FishingReceipt | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pending = useRef(false);
  const latest = useRef<FishingLedger | null>(null);
  const deferredRefresh = useRef<(() => void) | null>(null);
  const requests = useRef({ revision: 0 });
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    const pendingReads = requests.current;
    function refresh() {
      if (pending.current) {
        deferredRefresh.current = refresh;
        return;
      }
      const read = ++pendingReads.revision;
      fishingTransaction(owner)
        .then(({ ledger: saved }) => {
          if (live && read === pendingReads.revision) {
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
        })
        .catch(() => {
          if (live && read === pendingReads.revision) setFailed(true);
        });
    }
    const unsubscribe = subscribeHarbor(owner, refresh);
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      unsubscribe();
      deferredRefresh.current = null;
      pendingReads.revision++;
      if (site) onRod?.(IDLE_ROD);
      window.removeEventListener("focus", refresh);
    };
  }, [owner, site, onRod]);
  const line = ledger?.cast;
  const cast = line?.site === site ? line : null;
  const otherShore = site && line && line.site !== site && now <= line.end ? line.site : null;
  const phase = !cast ? "ready" : now < cast.bite ? "waiting" : now <= cast.end ? "bite" : "late";
  const boundary = line && now <= line.end ? (cast && now < cast.bite ? cast.bite : line.end + 1) : null;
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

  async function run(action?: FishingAction) {
    if (pending.current) return;
    const active = ++requests.current.revision;
    pending.current = true;
    setBusy(true);
    try {
      const change = await fishingTransaction(owner, action);
      if (active !== requests.current.revision) return;
      latest.current = change.ledger;
      setLedger(change.ledger);
      if (action?.type === "cast" && change.receipt?.type === "cast" && change.ledger.cast) {
        onRod?.({ ...IDLE_ROD, castAt: action.at, biteAt: change.ledger.cast.bite, endAt: change.ledger.cast.end });
      } else if (
        action?.type === "reel" &&
        cast &&
        (change.receipt?.type === "caught" || change.receipt?.type === "early" || change.receipt?.type === "late")
      ) {
        onRod?.(
          {
            castAt: cast.bite - 4000,
            biteAt: cast.bite,
            endAt: cast.end,
            reelAt: action.at,
            caught: change.receipt.type === "caught",
          },
          change.receipt.type === "caught" ? change.receipt.fish : undefined,
        );
      } else if (site) {
        onRod?.(restoredRod(change.ledger.cast, site));
      }
      setReceipt(change.receipt);
      setNow(Date.now());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
      const refresh = deferredRefresh.current;
      deferredRefresh.current = null;
      refresh?.();
    }
  }

  function fish() {
    if (!site || otherShore) return;
    const at = Date.now();
    if (cast && phase !== "late") void run({ type: "reel", site, id: cast.id, at });
    else
      void run({ type: "cast", site, id: crypto.randomUUID(), at, waitRoll: Math.random(), fishRoll: Math.random() });
  }
  const caught = receipt?.type === "caught" ? receipt.fish : null;
  const sold = receipt?.type === "sold" ? receipt.coins : null;
  const stock = ledger ? SPECIES.reduce((sum, id) => sum + ledger.basket[id], 0) : 0;
  const value = ledger ? basketValue(ledger) : 0;
  const title = site ? (site === "front" ? "frontPier" : "pier") : kind === "neonFishmonger" ? "market" : "tackle";
  function fishingStatus() {
    if (otherShore) return t("lineAtOtherPier", { pier: t(otherShore === "front" ? "frontPier" : "pier") });
    if (!cast && (line || receipt?.type === "stale")) return t("lineEnded");
    if (phase === "waiting") return t("waiting");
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
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={closeButton}
        backdropClassName={docked ? "bg-transparent supports-backdrop-filter:backdrop-blur-none" : "bg-[#0a1220]/60"}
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
                    <FishGuide site={site} />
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
                      <button type="button" className={primary} disabled={busy || Boolean(otherShore)} onClick={fish}>
                        {t(phase === "waiting" || phase === "bite" ? "reel" : "cast")}
                      </button>
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-[#d1ded8]">
                        <span>{t("basket", { count: stock })}</span>
                        <span>{t(ledger.upgraded ? "brassRig" : "standardRig")}</span>
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    aria-expanded={guide}
                    disabled={busy || (!guide && (phase === "bite" || phase === "waiting"))}
                    onClick={() => setGuide((open) => !open)}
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
