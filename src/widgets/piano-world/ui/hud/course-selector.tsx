"use client";

import { Check, Layers3, LockKeyhole, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RewardId } from "@/entities/character";
import { ItemArt } from "@/features/character-customize";
import { Dialog, DialogTrigger } from "@/shared/ui/dialog";
import type { CourseId } from "../../engine/course";
import type { PianoWorldCopy } from "../copy";
import { REWARD_OF } from "../hooks/use-course-run";
import { stages, stageEntry } from "../hooks/use-region-travel";
import { WorldDestination } from "./world-destination";
import { WorldMenuContent } from "./world-menu";
import list from "./world-destination.module.css";
import menu from "./world-menu.module.css";
import styles from "./course-hud.module.css";

type Props = {
  current: CourseId;
  rewards: readonly RewardId[];
  copy: Pick<PianoWorldCopy, "close" | "regions">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (stage: CourseId) => void;
};

export function CourseSelector({ current, rewards, copy, open, onOpenChange, onSelect }: Props) {
  const t = useTranslations("home.world");
  const highest = stages.findLastIndex(stage => stageEntry(stage, rewards) || stage === current);
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger className={styles.select}>
      <Layers3 size={16} aria-hidden />{t("stageSelect")}
    </DialogTrigger>
    <WorldMenuContent icon={Layers3} title={t("stageTitle")} closeLabel={copy.close}
      className={list.window}
      headingExtra={<span className={menu.subtitle}>{t("stageHighest", { number: highest + 1 })}</span>}>
      <div className={menu.panel}>
        <ol className={list.destinations}>
          {stages.map((stage, index) => {
            const here = stage === current;
            const locked = !here && !stageEntry(stage, rewards);
            const cleared = rewards.includes(REWARD_OF[stage]);
            return <WorldDestination key={stage} current={here} locked={locked}
              icon={locked ? <LockKeyhole size={17} /> : <ItemArt slot="hat" item={REWARD_OF[stage]} />}
              status={here ? <><MapPin size={15} aria-hidden />{t("stageHere")}</>
                : locked ? t("stageLocked") : cleared ? <><Check size={15} aria-hidden />{t("stageCleared")}</> : null}
              onSelect={() => { onOpenChange(false); onSelect(stage); }}>
              <span className={styles.stageName}>
                <small>{t("stageNumber", { number: index + 1 })}</small>
                {copy.regions[stage]}
              </span>
            </WorldDestination>;
          })}
        </ol>
        <p className={list.hint}>{t("stageHint")}</p>
      </div>
    </WorldMenuContent>
  </Dialog>;
}
