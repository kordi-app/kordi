import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { toast } from "sonner";
import messages from "@/shared/config/messages/ko.json";
import { completedJazzLessons, jazzLesson } from "@kordi/practice/jazz-voicings";
import { PopRoadmap } from "@/views/chord-practice/screen";
import { deviceRoadmapStore, useAccompaniment } from "@/features/accompaniment-playback";
import { usePianoInput } from "@/features/piano-player";
import { AccompanimentScreen } from "@/views/accompaniment/screen";
import { PracticeKeyboard } from "@/widgets/piano-keyboard";
import { Button } from "@/shared/ui/button";
import { Toaster } from "@/shared/ui/sonner";
import { validateChord } from "@kordi/music/chord-validator";
import { ACCOMPANIMENT_LESSONS, type AccompanimentResult } from "@kordi/practice/accompaniment";
import "./style.css";

type Progress = { lesson: string; mode: string; matched: number; onTime: number };
type Mode = "guided" | "play";
type Attempt = { lesson: string; mode: Mode; results: readonly AccompanimentResult[] };
type Page = "accompaniment" | "practice" | "quick" | "piano";
declare global {
  interface Window {
    kordi: {
      listProgress(): Promise<Progress[]>;
      saveProgress(lesson: string, mode: Mode, results: readonly AccompanimentResult[]): Promise<Progress[]>;
    };
  }
}

const chordTargets = ["C", "F", "G", "Am"];

function App() {
  const t = useTranslations("accompaniment.progress");
  const jazz = useTranslations("accompaniment.jazzCourse");
  const course = useTranslations("popRoadmap");
  const [page, setPage] = useState<Page>("accompaniment");
  const [lesson, setLesson] = useState(ACCOMPANIMENT_LESSONS[0]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [failedSave, setFailedSave] = useState<Attempt | null>(null);
  const [chordIndex, setChordIndex] = useState(0);
  const piano = usePianoInput(page === "accompaniment" && !!lesson.jazz);

  function save(attempt: Attempt) {
    setFailedSave(null);
    void window.kordi.saveProgress(attempt.lesson, attempt.mode, attempt.results).then((records) => {
      setProgress(records);
      toast.success(t("savedOnDevice"), { id: "accompaniment-progress-saved" });
    }).catch(() => setFailedSave(attempt));
  }

  useEffect(() => {
    void window.kordi.listProgress().then(setProgress).catch(() => setLoadError(true));
  }, []);

  const run = useAccompaniment(lesson, piano.activeNotes, (mode, results) => save({ lesson: lesson.id, mode, results }));
  const active = piano.activeNotes.map(({ midi }) => midi);
  const best = progress.filter((row) => row.lesson === lesson.id);

  function navigate(next: Page) {
    run.stop();
    setPage(next);
  }

  return (
    <main className="flex min-h-svh flex-col">
      <nav aria-label="연습 메뉴" className="mx-auto flex max-w-3xl flex-wrap gap-2 px-4 pt-4">
        {([["accompaniment", "코드 반주"], ["practice", "코드 연습"], ["piano", "자유 연주"]] as const).map(([id, title]) =>
          <Button key={id} variant={(page === id || (page === "quick" && id === "practice")) ? "default" : "ghost"} aria-pressed={page === id || (page === "quick" && id === "practice")} onClick={() => navigate(id)}>{title}</Button>,
        )}
      </nav>
      {page === "accompaniment" ? (
        <AccompanimentScreen
          lesson={lesson}
          learnedJazz={completedJazzLessons(progress.map(row => ({ lesson: row.lesson, bestMatched: row.matched })))}
          onSelectLesson={(item) => {
            run.selectLesson();
            setLesson(item);
          }}
          training={run}
          piano={piano}
          saveStatus={<>
            {best.length > 0 ? <p className="text-t3 text-muted-foreground">이 기기 기록 · 최고 {Math.max(...best.map(({ onTime }) => onTime))}/{lesson.bars.length}마디 박자에 맞음</p> : null}
            {loadError ? <p role="alert" className="text-t3 text-destructive">{t("loadFailed")}</p> : null}
            {failedSave?.lesson === lesson.id ? (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-t3 text-destructive">{t("saveFailed")}</p>
                <Button variant="outline" size="sm" onClick={() => save(failedSave)}>{t("retrySave")}</Button>
              </div>
            ) : null}
          </>}
        />
      ) : page === "practice" ? (
        <PopRoadmap piano={piano} store={deviceRoadmapStore}
          quickAction={<Button variant="outline" onClick={() => navigate("quick")}>{course("quick")}</Button>}
          libraryAction={<><Button variant="ghost" onClick={() => navigate("accompaniment")}>{course("library")}</Button>
            <Button variant="ghost" onClick={() => { run.selectLesson(); setLesson(jazzLesson("intro", 0)); navigate("accompaniment"); }}>{jazz("enter")}</Button></>} />
      ) : (
        <section aria-label={page === "piano" ? "자유 연주" : "코드 연습"} className="mx-auto max-w-3xl space-y-4 p-4">
          {page === "quick" ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => navigate("practice")}>{course("back")}</Button>
              <h2 className="text-t6 font-bold">{chordTargets[chordIndex]}</h2>
              {validateChord(chordTargets[chordIndex], active) ? <p role="status">맞았어요</p> : null}
              <Button onClick={() => setChordIndex((index) => (index + 1) % chordTargets.length)}>다음 코드</Button>
            </>
          ) : <h2 className="text-t6 font-bold">자유 연주</h2>}
          <PracticeKeyboard input={piano} showDynamics />
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider locale="ko" messages={messages} timeZone="Asia/Seoul">
    <App />
    <Toaster />
  </NextIntlClientProvider>,
);
