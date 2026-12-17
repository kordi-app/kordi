import type { ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { ArrowLeft, ArrowRight, ArrowBigUp, Sword, FlaskRound, Keyboard, Mouse, Pointer, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMediaQuery } from "@/shared/lib/react/use-media-query";
import { cn } from "@/shared/lib/utils";
import { emoteKeys, huntKeys } from "../world-keys";
import { EMOTES } from "../../engine/interactables";
import { WORLD_SHORTCUTS } from "../hooks/use-world-controls";
import { emoteIcons } from "./interaction-hud";
import { JumpIcon } from "./jump-icon";
import menu from "./world-menu.module.css";
import styles from "./world-controls-help.module.css";

function Control({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <li className={styles.row}>
    <div className={styles.diagram} aria-hidden>{children}</div>
    <div><h3>{title}</h3><p>{hint}</p></div>
  </li>;
}

function Drag({ touch }: { touch?: boolean }) {
  const Icon = touch ? Pointer : Mouse;
  return <><ArrowLeft size={18} /><Icon size={31} strokeWidth={1.5} /><ArrowRight size={18} /></>;
}

function KeyboardHelp({ closeLabel }: { closeLabel: string }) {
  const world = useTranslations("home.world");
  const t = useTranslations("home.world.controls");
  return <>
    <ul className={styles.list}>
      <Control title={t("move")} hint={t("keysMove")}>
        <span className={styles.cluster}><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>
        <span className={styles.cluster}><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></span>
      </Control>
      <Control title={t("run")} hint={t("keysRun")}><kbd><ArrowBigUp size={15} />Shift</kbd></Control>
      <Control title={t("jump")} hint={t("keysJump")}><kbd className={styles.space}>Space</kbd></Control>
      <Control title={t("turn")} hint={t("keysTurn")}><Drag /></Control>
      <Control title={t("interact")} hint={t("keysInteract")}><kbd>E</kbd><span>/</span><kbd>Enter</kbd></Control>
      <Control title={t("meadowCombat")} hint={t("keysCombat")}><kbd>{huntKeys.cut}</kbd><kbd>{huntKeys.chord}</kbd></Control>
      <Control title={t("meadowPotions")} hint={t("keysPotions")}><kbd>{huntKeys.health}</kbd><kbd>{huntKeys.focus}</kbd></Control>
      <Control title={t("emote")} hint={t("keysEmote")}>
        {EMOTES.map(id => <kbd key={id}>{emoteKeys[id]}</kbd>)}
      </Control>
    </ul>
    <div className={styles.shortcuts}>
      {WORLD_SHORTCUTS.map(({ kind, key, title }) => <span key={kind}><kbd>{key}</kbd>{world(title)}</span>)}
      <span><kbd>Esc</kbd>{closeLabel}</span>
    </div>
  </>;
}

function TouchHelp() {
  const t = useTranslations("home.world.controls");
  return <ul className={styles.list}>
    <Control title={t("move")} hint={t("touchMove")}><span className={styles.stick} /></Control>
    <Control title={t("run")} hint={t("touchRun")}><span className={cn(styles.stick, styles.run)} /></Control>
    <Control title={t("jump")} hint={t("touchJump")}><JumpIcon className={styles.jump} /></Control>
    <Control title={t("turn")} hint={t("touchTurn")}><Drag touch /></Control>
    <Control title={t("interact")} hint={t("touchInteract")}><Pointer className={styles.tap} /></Control>
    <Control title={t("meadowCombat")} hint={t("touchCombat")}><Sword /></Control>
    <Control title={t("meadowPotions")} hint={t("touchPotions")}><FlaskRound /></Control>
    <Control title={t("emote")} hint={t("touchEmote")}>
      <span className={styles.emotes}>{EMOTES.map(id => {
        const Icon = emoteIcons[id];
        return <Icon key={id} />;
      })}</span>
    </Control>
  </ul>;
}

export function WorldControlsHelp({ closeLabel }: { closeLabel: string }) {
  const t = useTranslations("home.world.controls");
  const touch = useMediaQuery("(pointer: coarse)");
  return <Tabs.Root defaultValue={touch ? "touch" : "keyboard"} className={menu.pages}>
    <Tabs.List aria-label={t("device")} className={menu.tabs}>
      <Tabs.Tab className={cn(menu.tab, styles.tab)} value="keyboard"><Keyboard size={18} aria-hidden />{t("keyboard")}</Tabs.Tab>
      <Tabs.Tab className={cn(menu.tab, styles.tab)} value="touch"><Smartphone size={16} aria-hidden />{t("touch")}</Tabs.Tab>
    </Tabs.List>
    <Tabs.Panel value="keyboard" className={cn(menu.panel, styles.panel)}><KeyboardHelp closeLabel={closeLabel} /></Tabs.Panel>
    <Tabs.Panel value="touch" className={cn(menu.panel, styles.panel)}><TouchHelp /></Tabs.Panel>
  </Tabs.Root>;
}
