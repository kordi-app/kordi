import { useTranslations } from "next-intl";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@/features/accompaniment-playback";
import { ChoiceField } from "@/shared/ui/choice-field";
import { cn } from "@/shared/lib/utils";
import styles from "./accompaniment-screen.module.css";

export function LessonPicker({ lesson, onSelect }: {
  lesson: AccompanimentLesson;
  onSelect: (lesson: AccompanimentLesson) => void;
}) {
  const t = useTranslations("accompaniment");
  return (
    <ChoiceField className={cn(styles.setting, styles.lessonField)} label={t("choose")} value={lesson.jazz ? "jazz" : lesson.id}
      options={ACCOMPANIMENT_LESSONS.map(({ id }) => ({ value: id, label: t(`lessons.${id}.title`) }))}
      onChange={id => {
        const selected = ACCOMPANIMENT_LESSONS.find(item => item.id === id);
        if (selected) onSelect(selected);
      }}
    />
  );
}
