"use client";

import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { hasNoteWallet } from "../../lib/neon-fishing";
import { useHarborLedger } from "../hooks/use-harbor-ledger";

export function NoteAmount({ amount, size = 20, showUnit = false }: {
  amount: number | undefined;
  size?: number;
  showUnit?: boolean;
}) {
  const t = useTranslations("wallet");
  const format = useFormatter();
  const label = amount === undefined ? t("unknown") : t("amount", { count: amount });
  return (
    <span role="img" aria-label={label}
      className="inline-flex items-center gap-1 align-middle whitespace-nowrap tabular-nums">
      <Image src="/world/currency/note.png" width={size} height={size} alt="" unoptimized
        className={showUnit ? "max-[24rem]:hidden" : undefined} />
      <span aria-hidden="true">{amount === undefined || showUnit ? label : format.number(amount)}</span>
    </span>
  );
}

export function NoteBalance({ amount, showUnit = false }: { amount: number | undefined; showUnit?: boolean }) {
  const t = useTranslations("wallet");
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold">
      <span className={showUnit ? "text-xs max-sm:hidden" : "text-xs"}>{t("label")}</span>
      <strong><NoteAmount amount={amount} size={showUnit ? 24 : 28} showUnit={showUnit} /></strong>
    </span>
  );
}

function MemberBalance({ owner }: { owner: string }) {
  const t = useTranslations("wallet");
  const snapshot = useHarborLedger(owner);
  if (!snapshot) return t("loading");
  if (!snapshot.ledger) return t("unavailable");
  return <NoteBalance amount={snapshot.ledger.coins} showUnit />;
}

export function InventoryWallet({ owner }: { owner: string }) {
  const t = useTranslations("wallet");
  return (
    <div role="status" className="ml-auto flex items-center gap-2 font-semibold text-[var(--menu-accent)]">
      {hasNoteWallet(owner) ? <MemberBalance owner={owner} /> : (
        <span className="text-xs font-normal text-[var(--menu-muted)]">{t("guestBalance")}</span>
      )}
    </div>
  );
}
