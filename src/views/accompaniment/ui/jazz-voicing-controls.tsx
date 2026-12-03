import { useTranslations } from "next-intl";
import { jazzLesson, jazzLessonId, jazzKeys, jazzStages, parseJazzId, type JazzExercise } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson, type AccompanimentLesson } from "@kordi/practice/accompaniment";
import { ChoiceField } from "@/shared/ui/choice-field";
import styles from "./accompaniment-screen.module.css";
import { Button } from "@/shared/ui/button";

function pickLearnedForm(forms: readonly JazzExercise[]) {
  const { stage, key } = forms[Math.floor(Math.random() * forms.length)];
  return jazzLesson(stage, key);
}

export function JazzVoicingControls({ exercise, onSelect, learned }: {
  exercise: JazzExercise; onSelect: (lesson: AccompanimentLesson) => void; learned: readonly string[];
}) {
  const t = useTranslations("accompaniment.jazzCourse");
  const completed = learned.map(parseJazzId);
  const options = completed.filter((item): item is JazzExercise =>
    !!item && (item.stage === "a" || item.stage === "b") &&
    (item.stage !== exercise.stage || item.key !== exercise.key));
  return <>
    <ChoiceField className={styles.setting} label={t("exercise")} value={exercise.stage}
      options={["shell" as const, ...jazzStages].map(stage => ({ value: stage, label: t(stage) }))}
      onChange={stage => onSelect(stage === "shell" ? findAccompanimentLesson("jazz")! : jazzLesson(stage, exercise.key))}
    />
    <ChoiceField className={styles.setting} label={t("key")} value={exercise.key}
      options={jazzKeys.map((name, key) => ({
        value: key, label: name,
        detail: learned.includes(jazzLessonId(exercise.stage, key)) ? t("learned") : undefined,
      }))}
      onChange={key => onSelect(jazzLesson(exercise.stage, key))}
    />
    {(exercise.stage === "a" || exercise.stage === "b" || options.length > 0) && (
      <div className={styles.mastery}>
        <p>{t("mastery", {
          a: completed.filter(item => item?.stage === "a").length,
          b: completed.filter(item => item?.stage === "b").length,
        })}</p>
        {options.length > 0 && <Button variant="outline" size="sm" onClick={() => onSelect(pickLearnedForm(options))}>{t("shuffle")}</Button>}
      </div>
    )}
  </>;
}
