import type { ReactNode } from "react";
import styles from "./world-shortcuts.module.css";

/** Only persistent shortcuts and place names fade. Gameplay prompts stay outside. */
export function WorldShortcuts({ moving, children }: { moving: boolean; children: ReactNode }) {
  return <div className={styles.group} data-hud-motion={moving ? "moving" : "idle"}>{children}</div>;
}
