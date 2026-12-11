"use client";

import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { useHarborLedger } from "../hooks/use-harbor-ledger";

export function NoteAmount({ amount, size = 20 }: { amount: number | undefined; size?: number }) {
  const t = useTranslations("wallet");
  const format = useFormatter();
  return (
    <span role="img" aria-label={amount === undefined ? t("unknown") : t("amount", { count: amount })}
      className="inline-flex items-center gap-1 align-middle whitespace-nowrap tabular-nums">
      <Image src="/world/currency/note.png" width={size} height={size} alt="" unoptimized />
      <span aria-hidden="true">{amount === undefined ? t("unknown") : format.number(amount)}</span>
    </span>
  );
}

export function NoteBalance({ amount }: { amount: number | undefined }) {
  const t = useTranslations("wallet");
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold">
      <span className="text-xs">{t("label")}</span>
      <strong><NoteAmount amount={amount} size={28} /></strong>
    </span>
  );
}

export function InventoryWallet({ owner }: { owner: string }) {
  const snapshot = useHarborLedger(owner);
  return (
    <div className="border-t border-[var(--field-line)] px-4 py-2 text-right">
      <NoteBalance amount={snapshot?.ledger?.coins} />
    </div>
  );
}
