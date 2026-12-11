"use client";

import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";
import { DialogContent } from "@/shared/ui/dialog";
import field from "./field-notebook.module.css";

export function FieldNotebookContent({ className, ...props }: ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent
      {...props}
      data-field-notebook=""
      showCloseButton={false}
      backdropClassName="bg-[#1f342e]/44 supports-backdrop-filter:backdrop-blur-none"
      className={cn(field.paper, "h-[min(50rem,92dvh)] max-w-[calc(100%-1rem)] gap-0 overflow-hidden p-0 sm:max-w-[min(54rem,94vw)]", className)}
    />
  );
}
