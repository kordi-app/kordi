import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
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
    await userEvent.click(within(canvasElement).getByRole("button", { name: /ii–V–I/ }));
  },
};
