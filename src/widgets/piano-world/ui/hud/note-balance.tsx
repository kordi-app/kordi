"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useHarborLedger } from "../hooks/use-harbor-ledger";

export function NoteBalance({ amount }: { amount: number | undefined }) {
  const t = useTranslations("wallet");
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap font-semibold tabular-nums">
      <Image src="/world/currency/note.png" width={30} height={30} alt="" unoptimized />
      <span className="text-xs">{t("label")}</span>
      <strong>{amount === undefined ? t("unknown") : t("amount", { count: amount })}</strong>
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
