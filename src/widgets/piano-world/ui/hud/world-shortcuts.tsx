import type { ReactNode } from "react";
import styles from "./world-shortcuts.module.css";

/** Shortcuts, place names and player status fade together. Gameplay prompts stay outside. */
export function WorldShortcuts({ moving, children }: { moving: boolean; children: ReactNode }) {
  return <div className={styles.group} data-hud-motion={moving ? "moving" : "idle"}>{children}</div>;
}
