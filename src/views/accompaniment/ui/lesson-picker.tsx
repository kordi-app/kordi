import { useTranslations } from "next-intl";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@/features/accompaniment-playback";
import styles from "./accompaniment-screen.module.css";

export function LessonPicker({ lesson, onSelect }: {
  lesson: AccompanimentLesson;
  onSelect: (lesson: AccompanimentLesson) => void;
}) {
  const t = useTranslations("accompaniment");
  return (
    <label className={styles.lessonField}>{t("choose")}
      <select value={lesson.jazz ? "jazz" : lesson.id}
        onChange={(event) => {
          const selected = ACCOMPANIMENT_LESSONS.find(({ id }) => id === event.target.value);
          if (selected) onSelect(selected);
        }}>
        {ACCOMPANIMENT_LESSONS.map(({ id }) => <option key={id} value={id}>{t(`lessons.${id}.title`)}</option>)}
      </select>
    </label>
  );
}
