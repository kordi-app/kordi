import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MeadowWalk } from "./meadow-walk";

const meta = {
  title: "Piano world/Windflower Meadow",
  component: MeadowWalk,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof MeadowWalk>;
export default meta;
export const Walk: StoryObj<typeof meta> = {};
