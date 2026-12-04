"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import {
  basketValue,
  FISH,
  REEL_PRICE,
  REEL_WINDOW,
  SPECIES,
  type FishingSite,
  type FishingAction,
  type FishingLedger,
  type FishingReceipt,
} from "../../lib/neon-fishing";
import { fishingTransaction } from "../../lib/neon-fishing-store";
import type { MarketStop } from "../../engine/neon-stops";
import { FishGuide } from "./fish-guide";
import { FishPlate, FishSpecimen } from "./specimen-view";
import { FishingArt } from "./art";

type PanelProps = { kind: MarketStop; owner: string; onClose: () => void };
const primary =
  "min-h-11 w-full rounded-lg border border-[#e7ca8a] bg-[#f4d792] px-4 font-bold text-[#24313c] hover:bg-[#ffe7b4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9be5df] disabled:cursor-default disabled:border-[#506169] disabled:bg-[#364850] disabled:text-[#ced8d3]";
const plate = "rounded-lg border border-[#52696f] bg-[#20333c]";

export function NeonFishingPanel(props: PanelProps) {
  return <FishingPanelContent key={JSON.stringify([props.owner, props.kind])} {...props} />;
}

function FishingPanelContent({ kind, owner, onClose }: PanelProps) {
  const t = useTranslations("neonFishing");
  const [ledger, setLedger] = useState<FishingLedger | null>(null);
  const site: FishingSite | null = kind === "hallFrontFishing" ? "front" : kind === "hallFishing" ? "north" : null;
  const [guide, setGuide] = useState(false);
  const [receipt, setReceipt] = useState<FishingReceipt | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pending = useRef(false);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    function refresh() {
      fishingTransaction(owner)
        .then(({ ledger: saved }) => {
          if (live) {
            setLedger(saved);
            setNow(Date.now());
            setFailed(false);
          }
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, [owner]);
  const cast = ledger?.cast?.site === site ? ledger.cast : null;
  const phase = !cast ? "ready" : now < cast.bite ? "waiting" : now <= cast.end ? "bite" : "late";
  useEffect(() => {
    if (!cast || (phase !== "waiting" && phase !== "bite")) return;
    const boundary = phase === "waiting" ? cast.bite : cast.end + 1;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, boundary - Date.now()));
    return () => window.clearTimeout(timer);
  }, [cast, phase]);

  async function run(action?: FishingAction) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const change = await fishingTransaction(owner, action);
      setLedger(change.ledger);
      setReceipt(change.receipt);
      setNow(Date.now());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function fish() {
    if (!site) return;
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
    if (phase === "waiting") return t("waiting");
    if (phase === "bite") return t("bite");
    if (phase === "late" || receipt?.type === "late") return t("late");
    if (receipt?.type === "early") return t("early");
    if (caught) return t("caught", { fish: t(caught) });
    return t("ready");
  }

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
        backdropClassName="bg-[#0a1220]/60"
        className="max-h-[90dvh] gap-0 overflow-y-auto overscroll-contain rounded-xl border border-[#708581] bg-[#182932] p-0 text-[#f2eddf] shadow-2xl sm:max-w-[25rem]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#52696f] bg-[#263c43] px-4 py-3">
          <DialogTitle className="text-lg font-bold tracking-tight text-[#ffdfaa]">{t(title)}</DialogTitle>
          <DialogClose
            ref={closeButton}
            aria-label={t("close")}
            className="grid size-10 shrink-0 place-items-center rounded-md border border-[#718782] hover:bg-[#3d5559] focus-visible:outline-2 focus-visible:outline-[#a4e7de]"
          >
            <X aria-hidden size={18} />
          </DialogClose>
        </div>
        <div className="grid gap-3 p-4">
          <DialogDescription className="text-sm leading-relaxed text-[#d8e0d8]">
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
                        {caught && !cast ? <FishSpecimen fish={caught} /> : <FishingArt wide scene={phase} />}
                        <div className="flex min-h-11 items-center border-t border-[#516c72] px-3 py-2" role="status">
                          <strong className={phase === "bite" ? "text-[#ffe199]" : "text-[#f1efe3]"}>
                            {fishingStatus()}
                          </strong>
                        </div>
                      </div>
                      <button type="button" className={primary} disabled={busy} onClick={fish}>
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
                    disabled={busy || phase === "bite" || phase === "waiting"}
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
        <p className="border-t border-[#42565c] px-4 py-2.5 text-xs text-[#c1cfca]">{t("local")}</p>
      </DialogContent>
    </Dialog>
  );
}
