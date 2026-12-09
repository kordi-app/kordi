import type { ReactNode } from "react";
import { KordiLogo } from "@/shared/ui/illustrations/kordi-logo";

export function AdminHeader({ children }: { children: ReactNode }) {
  return <header className="kordi-ops-bar">
    <div className="kordi-ops-bar-inner">
      <div className="kordi-ops-brand">
        <span aria-hidden="true"><KordiLogo size={20} /></span>
        <span>Kordi <strong>운영</strong></span>
      </div>
      {children}
    </div>
  </header>;
}
