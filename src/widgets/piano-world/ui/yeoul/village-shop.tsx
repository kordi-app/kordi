"use client";

import { useState } from "react";
import { ArrowRight, FlaskRound, Minus, Music, Plus } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { GOOGLE_LOGIN_URL } from "@/features/auth";
import { withNextParam } from "@/shared/lib/safe-next-path";
import { Dialog, DialogDescription } from "@/shared/ui/dialog";
import { hasNoteWallet, levelTotal, POTIONS, type Potion } from "../../lib/neon-fishing";
import { fishingTransaction, isHarborPriceConflict } from "../../lib/neon-fishing-store";
import { useHarborLedger } from "../hooks/use-harbor-ledger";
import { InventoryWallet, NoteAmount } from "../hud/note-balance";
import { WorldMenuContent } from "../hud/world-menu";
import { huntKeys } from "../world-keys";
import type { Keeper } from "./conversation";
import { PotionArt } from "./potion-art";
import styles from "./village-shop.module.css";

type Props = {
  owner: string;
  npc: Keeper;
  onClose: () => void;
  onTuned: (message: string) => void;
};

function Counter({ owner, npc, onTuned }: Props) {
  const t = useTranslations("home.world.villageShop");
  const a = useTranslations("home.world.attributes");
  const snapshot = useHarborLedger(owner);
  const [item, setItem] = useState<Potion>("health");
  const [quantity, setQuantity] = useState(1);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const leveling = npc === "lumi";
  const ledger = snapshot?.ledger;
  const stock = ledger?.potions;
  const level = ledger?.growth?.level;
  if (!snapshot) return <p role="status">{a("loading")}</p>;
  if (!ledger || !stock || !level)
    return (
      <div role="alert">
        {a("unavailable")}{" "}
        <button onClick={() => void fishingTransaction(owner).catch(() => {})}>{a("retry")}</button>
      </div>
    );

  const price = leveling ? levelTotal(level, quantity) : POTIONS[item].price * quantity;
  const key = [npc, item, quantity, level, stock.version, price, ledger.coins].join("/");
  const confirm = confirmation === key;
  const locked = confirm || busy;
  const affordable = price !== null && ledger.coins >= price;
  const quote = leveling
    ? a("spend", { level: level + quantity, price: price ?? 0 })
    : t("check", { item: t(item), count: quantity, price: price ?? 0 });

  async function submit() {
    if (busy || !affordable || price === null || !stock) return;
    setNotice("");
    if (!confirm) return setConfirmation(key);
    setBusy(true);
    try {
      const result = await fishingTransaction(
        owner,
        leveling
          ? { type: "levelUp", quantity, quotedPrice: price }
          : { type: "buyPotion", item, quantity, quotedPrice: price, potionVersion: stock.version },
      );
      if (result.receipt?.type === "leveled" && result.ledger.growth) {
        onTuned(t("tuned", { level: result.ledger.growth.level, count: quantity }));
      } else if (result.receipt?.type === "potionBought") {
        setNotice(t("done", { item: t(item), count: quantity }));
        setQuantity(1);
      } else setNotice(result.receipt?.type === "poor" ? a("poor") : t("failed"));
    } catch (error) {
      setNotice(t(isHarborPriceConflict(error) ? "changed" : "failed"));
    } finally {
      setBusy(false);
      setConfirmation(null);
    }
  }

  function choose(count: number) {
    setConfirmation(null);
    setNotice("");
    setQuantity(count);
  }
  return (
    <>
      {leveling ? (
        <div className={styles.levels}>
          <div>
            {t("current")}
            <strong>Lv. {level}</strong>
          </div>
          <ArrowRight size={22} aria-hidden />
          <div>
            {t("target")}
            <strong>Lv. {level + quantity}</strong>
          </div>
          <span>{t("points", { count: quantity })}</span>
        </div>
      ) : (
        <div className={styles.shelf}>
          {(["health", "focus", "revival"] as const).map((id) => (
            <button
              type="button"
              key={id}
              aria-pressed={id === item}
              disabled={locked}
              onClick={() => {
                setItem(id);
                choose(1);
              }}
            >
              <PotionArt item={id} />
              <strong>{t(id)}</strong>
              <span>
                {id === "revival" ? t("revivalHint") :
                  <>{t("restore", { key: id === "health" ? "HP" : "FP", value: POTIONS[id].restore })} · {huntKeys[id]}</>}
              </span>
              <span>{t("owned", { count: stock[id] ?? 0 })}</span>
              <NoteAmount amount={POTIONS[id].price} size={17} showUnit />
            </button>
          ))}
        </div>
      )}
      <div className={styles.quantity}>
        <span>{t(leveling ? "levels" : "count")}</span>
        <button
          type="button"
          aria-label={t("less")}
          disabled={locked || quantity <= 1}
          onClick={() => choose(quantity - 1)}
        >
          <Minus size={17} />
        </button>
        <strong>{quantity}</strong>
        <button
          type="button"
          aria-label={t("more")}
          disabled={locked || quantity >= 99 || !affordable}
          onClick={() => choose(quantity + 1)}
        >
          <Plus size={17} />
        </button>
      </div>
      <div className={styles.bill}>
        <div>
          {t("total")} <NoteAmount amount={price ?? undefined} size={19} showUnit />
        </div>
        {price !== null && (
          <div>
            {affordable ? (
              <>
                {t("after")} <NoteAmount amount={ledger.coins - price} size={17} showUnit />
              </>
            ) : (
              <strong>{t("short", { amount: price - ledger.coins })}</strong>
            )}
          </div>
        )}
      </div>
      <p className={styles.notice} role="status">
        {confirm ? quote : notice}
      </p>
      <div className={styles.actions}>
        {confirm && (
          <button type="button" disabled={busy} onClick={() => setConfirmation(null)}>
            {a("cancel")}
          </button>
        )}
        <button type="button" disabled={!affordable || busy} onClick={() => void submit()}>
          {busy
            ? a("saving")
            : leveling
              ? confirm
                ? a("buy")
                : t("up")
              : t(confirm ? "confirm" : "purchase")}
        </button>
      </div>
    </>
  );
}

export default function VillageShop(props: Props) {
  const t = useTranslations("home.world");
  const locale = useLocale();
  const member = hasNoteWallet(props.owner);
  const lumi = props.npc === "lumi";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <WorldMenuContent
        className={styles.window}
        icon={lumi ? Music : FlaskRound}
        title={t(lumi ? "villageShop.lumi" : "villageShop.apothecary")}
        closeLabel={t("close")}
        headingExtra={member && <InventoryWallet owner={props.owner} />}
      >
        <div className={styles.body}>
          <div className={styles.greeting} data-keeper={props.npc}>
            <Image src={lumi ? "/world/yeoul/lumi.png" : "/world/yeoul/moa.png"} width={80} height={80} alt="" />
            <DialogDescription>
              {t(lumi ? "villageShop.lumiTalk" : "villageShop.apothecaryTalk")}
            </DialogDescription>
          </div>
          {member ? (
            <Counter {...props} />
          ) : (
            <>
              <p>{t("villageShop.login")}</p>
              <div className={styles.actions}>
                <button
                  type="button"
                  onClick={() =>
                    window.location.assign(withNextParam(GOOGLE_LOGIN_URL, `/${locale}?region=yeoul`))
                  }
                >
                  {t("meadowGate.login")}
                </button>
              </div>
            </>
          )}
        </div>
      </WorldMenuContent>
    </Dialog>
  );
}
