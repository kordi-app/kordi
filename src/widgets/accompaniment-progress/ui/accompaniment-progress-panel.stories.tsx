import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { AccompanimentProgressPanel } from "./accompaniment-progress-panel";

const queryKey = ["accompaniment", "progress", 1];
const meta = {
  title: "Widgets/AccompanimentProgress",
  component: AccompanimentProgressPanel,
  args: { userId: 1 },
} satisfies Meta<typeof AccompanimentProgressPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NewLearner: Story = { parameters: { queries: [[queryKey, []]] } };

export const Practiced: Story = {
  parameters: {
    queries: [[queryKey, [
      { lesson: "popshape", mode: "guided", bestMatched: 2, bestOnTime: 0, lastPracticedAt: "2026-12-03T05:00:00Z" },
      { lesson: "pop", mode: "play", bestMatched: 4, bestOnTime: 4, lastPracticedAt: "2026-12-03T04:00:00Z" },
      { lesson: "jazz", mode: "guided", bestMatched: 3, bestOnTime: 2, lastPracticedAt: "2026-12-02T03:00:00Z" },
      { lesson: "rnb", mode: "guided", bestMatched: 2, bestOnTime: 1, lastPracticedAt: "2026-12-01T03:00:00Z" },
    ]]],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("레슨 1/4 완료")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "다음 레슨 · 네 박마다 코드 바꾸기" })).toHaveAttribute("href", "/ko/chord-practice?resume=1");
  },
};
