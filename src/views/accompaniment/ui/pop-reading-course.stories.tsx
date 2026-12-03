import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { usePianoInput } from "@/features/piano-player";
import type { ReadingStore } from "@kordi/practice/pop-reading";
import { PopReadingCourse } from "./pop-reading-course";

const example: ReadingStore = {
  read: async () => [
    { stage: "before", attemptId: "1", startedAt: 0, reviewAt: 1, results: ["onTime", "onTime", "late", "tryAgain", "onTime", "onTime", "onTime", "onTime"] },
    { stage: "practice", attemptId: "2", startedAt: 1, reviewAt: 1, results: ["onTime", "onTime"] },
    { stage: "after", attemptId: "3", startedAt: 2, reviewAt: 1, results: ["onTime", "onTime", "onTime", "onTime", "late", "onTime", "onTime", "onTime"] },
  ],
  write: async () => { throw Error("Offline fixture"); },
};
const meta = { title: "Views/Accompaniment/Pop reading check", component: PopReadingCourse } satisfies Meta<typeof PopReadingCourse>;
export default meta;

export const NextDay: StoryObj = {
  render: function Example() {
    const piano = usePianoInput();
    return <PopReadingCourse store={example} storageKey="storybook" piano={piano} onExit={() => {}} />;
  },
  play: async ({ canvas, userEvent }) => {
    await expect(await canvas.findByRole("button", { name: "G → Am 두 마디 연습" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "다음 날 악보 연주" })).toBeVisible();
    const details = canvas.getByText("늦거나 놓친 마디 2개");
    await userEvent.click(details);
    await expect(canvas.getByText(/3마디 · G → Am/)).toBeVisible();
  },
};
