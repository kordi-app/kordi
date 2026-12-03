import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@kordi/practice/accompaniment";
import { expect, within } from "storybook/test";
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
          position: { bar: 0, beat: 0 },
          start: async (mode) => setMode(mode),
          stop: () => setMode(null),
        }}
      />
    );
  },
  play: async ({ canvas, userEvent }) => {
    const pop = canvas.getByRole("button", { name: "팝 발라드" });
    const jazz = canvas.getByRole("button", { name: "재즈 ii–V–I" });
    await expect(pop).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(jazz);
    await expect(jazz).toHaveAttribute("aria-pressed", "true");
    await expect(pop).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByText("Dm7")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "건반 안내로 연습" }));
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
          results: finished ? ["onTime", "late", "tryAgain"] : [],
          start: async () => setFinished(false),
        }}
      />
    );
  },
  play: async ({ canvas }) => {
    const result = within(canvas.getByRole("region", { name: "연습 결과" }));
    await expect(result.getByText("1/3", { exact: true })).toBeVisible();
    await expect(result.getByText("코드 성공 2/3마디")).toBeVisible();
    await expect(result.getAllByRole("listitem")).toHaveLength(3);
  },
};
