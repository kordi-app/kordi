import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ACCOMPANIMENT_LESSONS, type AccompanimentLesson } from "@kordi/practice/accompaniment";
import { expect } from "storybook/test";
import { useAccompaniment } from "@/features/chord-practice";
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
    await userEvent.click(canvas.getByRole("button", { name: "건반 안내로 연습" }));
    await expect(canvas.getByText("건반 안내로 연습", { exact: true })).toHaveAttribute("data-motion", "status-text");
    await userEvent.click(canvas.getByRole("button", { name: "정지" }));
    await expect(canvas.getByRole("button", { name: "건반 안내로 연습" })).toBeVisible();
  },
};
