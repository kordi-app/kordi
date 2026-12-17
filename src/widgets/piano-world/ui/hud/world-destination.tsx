import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import styles from "./world-destination.module.css";

export function WorldDestination({ current, locked, label, icon, status, onSelect, children }: {
  current: boolean;
  locked: boolean;
  label?: string;
  icon: ReactNode;
  status?: ReactNode;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <button type="button" className={styles.destination} disabled={current || locked}
        aria-current={current ? "location" : undefined} aria-label={label} onClick={onSelect}>
        <span className={styles.slot} aria-hidden>{icon}</span>
        {children}
        {status && <span className={styles.here}>{status}</span>}
        {!current && !locked && <ChevronRight size={18} strokeWidth={1.5} aria-hidden />}
      </button>
    </li>
  );
}
