"use client";

import { useRef, type ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import { DialogClose, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import menu from "./world-menu.module.css";

type Props = {
  icon: LucideIcon;
  title: string;
  closeLabel: string;
  headingExtra?: ReactNode;
  children: ReactNode;
  className?: string;
  finalFocus?: boolean;
  "data-world-inventory"?: string;
};

export function WorldMenuContent({ icon: Icon, title, closeLabel, headingExtra, children, className, ...props }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  return (
    <DialogContent
      {...props}
      initialFocus={close}
      showCloseButton={false}
      backdropClassName="bg-black/45 supports-backdrop-filter:backdrop-blur-none"
      className={cn(menu.window, className)}
    >
      <header className={menu.heading}>
        <DialogTitle className={menu.title}>
          <Icon size={22} strokeWidth={1.5} aria-hidden />
          {title}
        </DialogTitle>
        {headingExtra}
        <DialogClose ref={close} aria-label={closeLabel} className={menu.close}>
          <X size={21} strokeWidth={1.5} aria-hidden />
        </DialogClose>
      </header>
      {children}
    </DialogContent>
  );
}
