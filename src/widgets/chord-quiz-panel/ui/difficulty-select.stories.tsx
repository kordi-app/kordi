import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn } from "storybook/test";
import { DifficultySelect } from "./difficulty-select";

const meta = {
  title: "Widgets/ChordQuizPanel/DifficultySelect",
  component: DifficultySelect,
  tags: ["autodocs"],
  args: { onSelect: fn(), isLoading: false },
} satisfies Meta<typeof DifficultySelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const medium = canvas.getByRole("button", { name: /보통/ });
    await expect(medium).toHaveTextContent("Dsus4");
    medium.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onSelect).toHaveBeenCalledWith("MEDIUM");
  },
};

/** Buttons disabled while the quiz chords are being fetched. */
export const Loading: Story = { args: { isLoading: true } };
