import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AccompanimentPage } from "./accompaniment-page";

const meta = {
  title: "Views/Accompaniment",
  component: AccompanimentPage,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AccompanimentPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PopBallad: Story = {};

export const Jazz: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: "반주 과제" }), "jazz");
  },
};

export const JazzIntro: Story = {
  args: { initialLesson: "jintro0" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("combobox", { name: "보이싱 과제" })).toHaveValue("intro");
    const keyboard = within(canvas.getByRole("group", { name: "피아노 건반" }));
    await expect(keyboard.getByRole("button", { name: "C3" })).toBeInTheDocument();
    await expect(keyboard.getByRole("button", { name: "C6" })).toBeInTheDocument();
  },
};
