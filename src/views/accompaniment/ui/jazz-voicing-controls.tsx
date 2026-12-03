import { useTranslations } from "next-intl";
import { jazzLesson, jazzLessonId, jazzKeys, jazzStages, parseJazzId, type JazzExercise, type JazzStage } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson, type AccompanimentLesson } from "@kordi/practice/accompaniment";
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
    <label>{t("exercise")}
      <select value={exercise.stage} onChange={event => onSelect(event.target.value === "shell" ? findAccompanimentLesson("jazz")! : jazzLesson(event.target.value as JazzStage, exercise.key))}>
        <option value="shell">{t("shell")}</option>
        {jazzStages.map(stage => <option key={stage} value={stage}>{t(stage)}</option>)}
      </select>
    </label>
    <label>{t("key")}
      <select value={exercise.key} onChange={event => onSelect(jazzLesson(exercise.stage, Number(event.target.value)))}>
        {jazzKeys.map((name, i) => <option key={name} value={i}>{name}{learned.includes(jazzLessonId(exercise.stage, i)) ? " ✓" : ""}</option>)}
      </select>
    </label>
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
