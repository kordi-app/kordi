import type { Meta, StoryObj } from "@storybook/nextjs-vite";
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
      { lesson: "pop", mode: "play", bestMatched: 4, bestOnTime: 4, lastPracticedAt: "2026-12-03T04:00:00Z" },
      { lesson: "jazz", mode: "guided", bestMatched: 3, bestOnTime: 2, lastPracticedAt: "2026-12-02T03:00:00Z" },
      { lesson: "rnb", mode: "guided", bestMatched: 2, bestOnTime: 1, lastPracticedAt: "2026-12-01T03:00:00Z" },
    ]]],
  },
};
