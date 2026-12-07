import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen, userEvent } from "storybook/test";
import { NeonDj } from "./neon-dj";

const meta = {
  title: "Piano world/Neon/Midnight DJ",
  component: NeonDj,
  args: { owner: "storybook-midnight-dj", play: fn(), drum: fn(), onClose: fn() },
} satisfies Meta<typeof NeonDj>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Booth: Story = {};
export const KeyboardSet: Story = {
  play: async () => {
    const start = await screen.findByRole("button", { name: /게임 시작|Start game/i });
    start.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("button", { name: /비트 치기|Hit the beat/i })).toHaveFocus();
  },
};
