"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/dialog";

export const NEON_ACTION =
  "min-h-11 rounded-lg bg-[#9fe5d7] px-4 py-2 font-semibold text-[#102b33] hover:bg-[#c7fae9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50";

export function NeonActivityDialog({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations("neonDistrict");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        backdropClassName="bg-slate-950/55"
        className="max-h-[88dvh] gap-4 overflow-y-auto rounded-2xl border border-[#668a99] bg-[#132531] p-5 text-[#f1f6f7] shadow-2xl sm:max-w-md"
      >
        <header className="pr-10">
          <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
          <DialogDescription className="mt-2 break-keep text-[#bfd2d8]">{description}</DialogDescription>
        </header>
        <DialogClose
          aria-label={t("close")}
          className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-white/10 focus-visible:outline-2"
        >
          <X aria-hidden size={18} />
        </DialogClose>
        {children}
      </DialogContent>
    </Dialog>
  );
}
