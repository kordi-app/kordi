"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Scissors, X } from "lucide-react";
import { EMPTY_TAILOR_LOOK, TAILOR_PRICES, TAILOR_STOCK, tryTailorItem, type Appearance, type TailorItemId, type TailorSlot } from "@/entities/character";
import { CharacterPreview } from "@/features/character-customize";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";
import { fishingTransaction, isHarborPriceConflict } from "../lib/neon-fishing-store";
import { hasNoteWallet, type FishingLedger } from "../lib/neon-fishing";
import { useHarborLedger } from "./hooks/use-harbor-ledger";
import { cn } from "@/shared/lib/utils";
import menu from "./hud/world-menu.module.css";
import { NoteAmount, NoteBalance } from "./hud/note-balance";
import { Link } from "@/shared/config/i18n/navigation";
import { ROUTES } from "@/shared/config/routes";
import styles from "./tailor-shop.module.css";

interface Props {
  owner: string;
  appearance: Appearance;
  snapshot: { ledger: FishingLedger | null } | null;
  onClose: () => void;
}
const slots = Object.keys(TAILOR_STOCK) as TailorSlot[];

export function LiveTailorShop(props: Omit<Props, "snapshot">) {
  const snapshot = useHarborLedger(props.owner);
  return <TailorShop {...props} snapshot={snapshot} />;
}

export function TailorShop({ owner, appearance, snapshot, onClose }: Props) {
  const t = useTranslations("tailor");
  const [slot, setSlot] = useState<TailorSlot>("garment");
  const [selected, setSelected] = useState<TailorItemId>(TAILOR_STOCK.garment[0]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const close = useRef<HTMLButtonElement>(null);
  const ledger = snapshot?.ledger;
  const owned = ledger?.wardrobe.owned.includes(selected);
  const look = ledger?.wardrobe.look ?? EMPTY_TAILOR_LOOK;
  const equipped = look[slot] === selected;
  const price = TAILOR_PRICES[selected];
  const member = hasNoteWallet(owner);
  const wallet = useTranslations("wallet");
  const balance = ledger?.coins ?? 0;

  function select(item: TailorItemId) { setSelected(item); setNotice(""); }
  async function purchase() {
    if (!member || inFlight.current || !ledger || equipped) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const { receipt } = await fishingTransaction(owner, { type: owned ? "wearFashion" : "buyFashion", item: selected });
      const name = t(`items.${selected}.name`);
      setNotice(receipt?.type === "poor" ? t("insufficient") : t(owned ? "worn" : "purchased", { name }));
    } catch (error) { setNotice(isHarborPriceConflict(error) ? wallet("priceChanged") : t("unavailable")); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent initialFocus={close} showCloseButton={false} className={cn(menu.window, styles.shop)}
        backdropClassName="bg-black/45 supports-backdrop-filter:backdrop-blur-none">
        <header className={menu.heading}>
          <DialogTitle className={menu.title}><Scissors aria-hidden size={21} strokeWidth={1.5} />{t("title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("intro")}</DialogDescription>
          {member && <div className={styles.purse}><NoteBalance amount={ledger?.coins} /></div>}
          <DialogClose ref={close} className={menu.close} aria-label={t("close")}><X size={21} strokeWidth={1.5} aria-hidden /></DialogClose>
        </header>
        <div className={styles.main}>
          <div className={styles.fitting}>
            <CharacterPreview inWorld appearance={appearance} tailoring={tryTailorItem(look, selected)} />
            <div className={styles.detail}><h3>{t(`items.${selected}.name`)}</h3><p>{t(`items.${selected}.detail`)}</p></div>
          </div>
          <div className={styles.stock}>
            <div className={styles.categories} role="group" aria-label={t("categories")}>
              {slots.map((category) => <button type="button" className={menu.tab} key={category} aria-pressed={slot === category}
                onClick={() => { setSlot(category); select(TAILOR_STOCK[category][0]); }}>{t(`slots.${category}`)}</button>)}
            </div>
            <div key={slot} className={styles.shelf} role="region" aria-label={t(`slots.${slot}`)} tabIndex={0}>
              {TAILOR_STOCK[slot].map((id) => <button type="button" key={id} aria-pressed={selected === id} className={styles.card}
                onClick={() => select(id)}>
                <span className={styles.art} aria-hidden style={{ backgroundImage: `url(/world/tailor/${id}.webp)` }} />
                <strong>{t(`items.${id}.name`)}</strong><span>{ledger?.wardrobe.owned.includes(id) ? t("owned") : <NoteAmount amount={TAILOR_PRICES[id]} />}</span>
              </button>)}
            </div>
          </div>
        </div>
        <footer className={styles.footer}>
          <p role="status">{!member ? wallet("guestFitting") : notice || (snapshot && !ledger ? t("unavailable") : !owned && ledger && balance < price ? t.rich("short", { money: () => <NoteAmount amount={price - balance} /> }) : "")}</p>
          {member ? <button type="button" disabled={!ledger || busy || equipped || (!owned && balance < price)} onClick={() => void purchase()}>
            {equipped ? t("equipped") : owned ? t("equip") : t.rich("buy", { money: () => <NoteAmount amount={price} /> })}
          </button> : <Link href={ROUTES.LOGIN}>{wallet("signIn")}</Link>}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
