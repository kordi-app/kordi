import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/shared/config/messages/ko.json";
import { useAccompaniment } from "@/features/chord-practice/lib/use-accompaniment";
import { usePianoInput } from "@/features/piano-player/lib/use-piano-input";
import { AccompanimentScreen } from "@/views/accompaniment/ui/accompaniment-screen";
import { PracticeKeyboard } from "@/widgets/piano-keyboard/ui/practice-keyboard";
import { Button } from "@/shared/ui/button";
import { validateChord } from "@kordi/music/chord-validator";
import { ACCOMPANIMENT_LESSONS, type AccompanimentResult } from "@kordi/practice/accompaniment";
import "./style.css";

type Progress = { lesson: string; mode: string; matched: number; onTime: number };
type Mode = "guided" | "play";
type Page = "accompaniment" | "practice" | "piano";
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
  const [page, setPage] = useState<Page>("accompaniment");
  const [lesson, setLesson] = useState(ACCOMPANIMENT_LESSONS[0]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [saveError, setSaveError] = useState(false);
  const [chordIndex, setChordIndex] = useState(0);
  const piano = usePianoInput();

  function save(mode: Mode, results: readonly AccompanimentResult[]) {
    void window.kordi.saveProgress(lesson.id, mode, results).then(setProgress).catch(() => setSaveError(true));
  }

  useEffect(() => {
    void window.kordi.listProgress().then(setProgress).catch(() => setSaveError(true));
  }, []);

  const run = useAccompaniment(lesson, piano.activeNotes, save);
  const active = piano.activeNotes.map(({ midi }) => midi);
  const best = progress.filter((row) => row.lesson === lesson.id);

  function navigate(next: Page) {
    run.stop();
    setPage(next);
  }

  return (
    <main>
      <nav aria-label="연습 메뉴" className="mx-auto flex max-w-3xl flex-wrap gap-2 px-4 pt-4">
        {([["accompaniment", "코드 반주"], ["practice", "코드 연습"], ["piano", "자유 연주"]] as const).map(([id, title]) =>
          <Button key={id} variant={page === id ? "default" : "ghost"} aria-pressed={page === id} onClick={() => navigate(id)}>{title}</Button>,
        )}
      </nav>
      {page === "accompaniment" ? (
        <AccompanimentScreen
          lesson={lesson}
          onSelectLesson={(item) => {
            run.selectLesson();
            setLesson(item);
            setSaveError(false);
          }}
          training={run}
          piano={piano}
          saveStatus={<>
            {best.length > 0 ? <p className="text-t3 text-muted-foreground">이 기기 기록 · 최고 {Math.max(...best.map(({ onTime }) => onTime))}/{lesson.bars.length}마디 박자에 맞음</p> : null}
            {saveError ? <p role="alert" className="text-t3 text-destructive">이 기기에 기록을 저장하거나 불러오지 못했어요.</p> : null}
          </>}
        />
      ) : (
        <section aria-label={page === "piano" ? "자유 연주" : "코드 연습"} className="mx-auto max-w-3xl space-y-4 p-4">
          {page === "practice" ? (
            <>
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
  </NextIntlClientProvider>,
);
