import { jazzLesson } from "@kordi/practice/jazz-voicings";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@kordi/practice/accompaniment";
import { expect, screen, waitFor, within } from "storybook/test";
import { useAccompaniment } from "@/features/accompaniment-playback";
import { usePianoInput } from "@/features/piano-player";
import { AccompanimentScreen } from "./accompaniment-screen";

const meta = {
  title: "Views/Accompaniment/Screen",
  component: AccompanimentScreen,
} satisfies Meta<typeof AccompanimentScreen>;

export default meta;

export const ModeTransition: StoryObj = {
  render: function ModeTransition() {
    const [lesson, setLesson] = useState<AccompanimentLesson>(ACCOMPANIMENT_LESSONS[0]);
    const [mode, setMode] = useState<ReturnType<typeof useAccompaniment>["mode"]>(null);
    const piano = usePianoInput();
    const training = useAccompaniment(lesson, piano.activeNotes);
    return (
      <AccompanimentScreen
        lesson={lesson}
        onSelectLesson={(lesson) => {
          setMode(null);
          setLesson(lesson);
        }}
        piano={{ ...piano, startAudio: async () => {} }}
        training={{
          ...training,
          mode,
          position: { bar: 0, beat: 2 },
          start: async (mode) => setMode(mode),
          stop: () => setMode(null),
        }}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^반주 과제/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "재즈 두 박 전환" }));
    await expect(canvas.getByText("Dm7")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "건반 안내로 연습" }));
    const chart = canvas.getByRole("figure", { name: "코드 악보" });
    await expect(chart.querySelector('[aria-current="step"] [data-current-chord]')).toHaveTextContent("G7");
    await expect(chart.querySelector("[data-current-beat]")).toHaveAttribute("data-current-beat", "3");
    await expect(canvas.getByText("건반 안내로 연습", { exact: true })).toHaveAttribute("data-motion", "status-text");
    await userEvent.click(canvas.getByRole("button", { name: "정지" }));
    await expect(canvas.getByRole("button", { name: "건반 안내로 연습" })).toBeVisible();
  },
};

export const CompletedResult: StoryObj = {
  render: function CompletedResult() {
    const lesson = ACCOMPANIMENT_LESSONS[1];
    const [finished, setFinished] = useState(true);
    const piano = usePianoInput();
    const training = useAccompaniment(lesson, piano.activeNotes);
    return (
      <AccompanimentScreen
        lesson={lesson}
        onSelectLesson={() => {}}
        piano={{ ...piano, startAudio: async () => {} }}
        training={{
          ...training,
          completedMode: finished ? "play" : null,
          results: finished ? ["onTime", "late", "tryAgain"] : [],
          barDetails: finished ? [["onTime"], ["late"], ["tryAgain"]] : [],
          start: async (mode) => { if (mode === "play") setFinished(false); },
        }}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    const result = within(canvas.getByRole("region", { name: "연습 결과" }));
    await expect(result.getByText("1/3", { exact: true })).toBeVisible();
    await userEvent.click(result.getByRole("button", { name: "마디별 결과" }));
    const detail = within(await screen.findByRole("dialog"));
    await waitFor(() => expect(detail.getByText("코드 성공 2/3마디")).toBeVisible());
    await expect(detail.getAllByRole("listitem")).toHaveLength(3);
    await expect(detail.getByRole("button", { name: "2–3마디 연습" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(result.getByRole("button", { name: "다시 연주" }));
    await expect(canvas.getByText("Dm7")).toBeVisible();
  },
};

export const JazzForms: StoryObj = {
  render: function JazzForms() {
    const [lesson, setLesson] = useState(jazzLesson("a", 0));
    const piano = usePianoInput(true);
    const training = useAccompaniment(lesson, piano.activeNotes);
    return <AccompanimentScreen lesson={lesson} piano={piano} training={training}
      learnedJazz={["ja0", "jb1"]} onSelectLesson={setLesson} />;
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^보이싱 과제/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "B폼 연결" }));
    await userEvent.click(canvas.getByRole("button", { name: /^조성/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "F 완료" }));
    await expect(canvas.getByRole("figure")).toHaveTextContent("Gm7");
    await userEvent.click(canvas.getByRole("button", { name: "익힌 조·폼 섞기" }));
    await expect(canvas.getByRole("button", { name: /^보이싱 과제/ })).toHaveTextContent("A폼 연결");
    await expect(canvas.getByRole("button", { name: /^조성/ })).toHaveTextContent("C");
    await userEvent.click(canvas.getByRole("button", { name: /^보이싱 과제/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "기본 셸 보이싱" }));
    await waitFor(() => expect(canvas.getByRole("button", { name: "재즈 9·13과 A/B폼" })).toHaveFocus());
  },
};
