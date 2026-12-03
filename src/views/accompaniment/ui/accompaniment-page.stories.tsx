import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, screen, within } from "storybook/test";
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
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^반주 과제/ }));
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "재즈 ii–V–I" }));
  },
};

export const JazzIntro: Story = {
  args: { initialLesson: "jintro0" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: /^보이싱 과제/ })).toHaveTextContent("셸에서 9·13으로");
    const keyboard = within(canvas.getByRole("group", { name: "피아노 건반" }));
    await expect(keyboard.getByRole("button", { name: "C3" })).toBeInTheDocument();
    await expect(keyboard.getByRole("button", { name: "C6" })).toBeInTheDocument();
  },
};
