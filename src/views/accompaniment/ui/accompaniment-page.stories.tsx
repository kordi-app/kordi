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
    const canvas = within(canvasElement);
    const picker = canvas.queryByRole("combobox", { name: "반주 과제" });
    if (picker) await userEvent.selectOptions(picker, "jazz");
    else await userEvent.click(canvas.getByRole("button", { name: "재즈 ii–V–I" }));
  },
};
