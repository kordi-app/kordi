import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, screen, userEvent, waitFor } from "storybook/test";
import type { RankingDifficulty, RankingEntry } from "@/entities/ranking";
import { RankingBoard } from "./ranking-board";

const NICKNAMES = ["코드마스터", "쇼팽덕후", "건반요정", "재즈하는고양이", "밤의피아니스트", "하농중독", "도레미파솔", "블루노트"];

function makeRankings(topScore: number, count: number): RankingEntry[] {
  return NICKNAMES.slice(0, count).map((nickname, i) => ({
    nickname,
    profileImageUrl: null,
    totalScore: topScore - i * 117,
    correctCount: Math.max(10 - i, 4),
    totalCount: 10,
  }));
}

const ADVENTURE = [
  { rank: 1, nickname: "재즈냥", profileImageUrl: null, score: 18_400, defeated: 31 },
  { rank: 2, nickname: "코드왕", profileImageUrl: null, score: 12_150, defeated: 24 },
  { rank: 3, nickname: "새벽연습", profileImageUrl: null, score: 8_300, defeated: 19 },
];
const seed = (byDifficulty: Record<RankingDifficulty, RankingEntry[]>) => [
  ...(Object.keys(byDifficulty) as RankingDifficulty[]).map((d) => [["ranking", d, "ALL"], byDifficulty[d]]),
  [["adventure", "rankings"], ADVENTURE],
];

const meta = {
  title: "Widgets/RankingBoard",
  component: RankingBoard,
  tags: ["autodocs"],
  decorators: [(Story) => <div className="max-w-xl">{Story()}</div>],
} satisfies Meta<typeof RankingBoard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Switch difficulty with the pills; HARD has only a few entries. */
export const Default: Story = {
  parameters: {
    queries: seed({ EASY: makeRankings(1920, 8), MEDIUM: makeRankings(1650, 6), HARD: makeRankings(1210, 2) }),
  },
};

export const Empty: Story = {
  parameters: { queries: seed({ EASY: [], MEDIUM: [], HARD: [] }) },
};

export const FriendsAsGuest: Story = {
  args: { isSignedIn: false },
  parameters: Default.parameters,
  play: async ({ canvas }) => {
    const friends = canvas.getByRole("button", { name: /^(친구|Friends)$/ });
    friends.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("dialog")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(friends).toHaveFocus());
    await expect(canvas.getByText("코드마스터")).toBeVisible();
  },
};
