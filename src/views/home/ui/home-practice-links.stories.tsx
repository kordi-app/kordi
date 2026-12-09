import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { HomePracticeLinks } from "./home-practice-links";

const meta = {
  title: "Views/Home/PracticeLinks",
  component: HomePracticeLinks,
} satisfies Meta<typeof HomePracticeLinks>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Guest: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: /^(자유 연주|Free Play)$/ })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: /첫 레슨 시작|Start the first lesson/i })).not.toBeInTheDocument();
  },
};
export const ReturningPlayer: Story = {
  args: { userId: 42 },
  parameters: { queries: [[["accompaniment", "progress", 42], [
    { lesson: "rnb", mode: "guided", lastPracticedAt: "2026-01-05T00:00:00Z" },
    { lesson: "jazz", mode: "play", lastPracticedAt: "2026-01-06T00:00:00Z" },
  ]]] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "재즈 ii–V–I 이어하기" })).toHaveAttribute("href", "/ko/chord-practice/accompaniment?lesson=jazz");
  },
};

export const ReturningCoursePlayer: Story = {
  args: { userId: 42 },
  parameters: { queries: [[["accompaniment", "progress", 42], [
    { lesson: "jazz", mode: "play", lastPracticedAt: "2026-12-01T00:00:00Z" },
    { lesson: "popshape", mode: "guided", bestMatched: 2, bestOnTime: 0, lastPracticedAt: "2026-12-02T00:00:00Z" },
  ]]] },
  play: async ({ canvas }) => {
    const resume = await canvas.findByRole("link", { name: "네 박마다 코드 바꾸기 이어하기" });
    await expect(resume).toHaveAttribute("href", "/ko/chord-practice?resume=1");
  },
};
