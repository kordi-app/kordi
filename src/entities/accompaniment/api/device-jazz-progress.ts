import { jazzKeys, jazzStages, jazzLessonId, type JazzLessonId } from "@kordi/practice/jazz-voicings";

const prefix = "kordi:jazz-voicings:v1:";
export function readDeviceJazzLessons() {
  return jazzStages.flatMap(stage => jazzKeys.flatMap((_, key) => {
    const id = jazzLessonId(stage, key);
    return localStorage.getItem(prefix + id) === "1" ? [id] : [];
  }));
}

export function saveDeviceJazzLesson(id: JazzLessonId) {
  localStorage.setItem(prefix + id, "1");
}
