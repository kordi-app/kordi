import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { MeadowWalk } from "./meadow-walk";

const meta = {
  title: "Piano world/Windflower Meadow",
  component: MeadowWalk,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof MeadowWalk>;
export default meta;
export const Walk: StoryObj<typeof meta> = {};

export const Pasture: StoryObj<typeof meta> = { args: { field: "pasture" } };

export const BellLamb: StoryObj<typeof meta> = {
  args: { field: "pasture" },
  play: async ({ canvas, userEvent }) => {
    const stop = await canvas.findByRole("button", { name: "방울양" });
    await userEvent.click(stop);
    await expect(stop).toBeVisible();
  },
};
