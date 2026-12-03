import { useTranslations } from "next-intl";
import { jazzLesson, jazzLessonId, jazzKeys, jazzStages, parseJazzId, type JazzExercise, type JazzStage } from "@kordi/practice/jazz-voicings";
import { findAccompanimentLesson, type AccompanimentLesson } from "@kordi/practice/accompaniment";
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
  const control = "min-h-10 rounded-control border border-control-border bg-background px-2 text-sm";
  return <div className="flex flex-wrap items-end gap-2">
    <label className="grid gap-1 text-xs">{t("exercise")}
      <select className={control} value={exercise.stage} onChange={event => onSelect(event.target.value === "shell" ? findAccompanimentLesson("jazz")! : jazzLesson(event.target.value as JazzStage, exercise.key))}>
        <option value="shell">{t("shell")}</option>
        {jazzStages.map(stage => <option key={stage} value={stage}>{t(stage)}</option>)}
      </select>
    </label>
    <label className="grid gap-1 text-xs">{t("key")}
      <select className={control} value={exercise.key} onChange={event => onSelect(jazzLesson(exercise.stage, Number(event.target.value)))}>
        {jazzKeys.map((name, i) => <option key={name} value={i}>{name}{learned.includes(jazzLessonId(exercise.stage, i)) ? " ✓" : ""}</option>)}
      </select>
    </label>
    <Button variant="outline" size="sm" disabled={!options.length} onClick={() => onSelect(pickLearnedForm(options))}>{t("shuffle")}</Button>
    <p className="self-center text-xs text-muted-foreground">{t("mastery", {
      a: completed.filter(item => item?.stage === "a").length,
      b: completed.filter(item => item?.stage === "b").length,
    })}</p>
  </div>;
}
