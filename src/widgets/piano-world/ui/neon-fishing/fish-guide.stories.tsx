import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FishGuide } from "./fish-guide";

const meta = {
  title: "Piano world/Fishing/Local species",
  component: FishGuide,
  decorators: [
    (Story) => (
      <div className="max-w-sm rounded-xl bg-[#182932] p-4 text-[#f2eddf]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FishGuide>;
export default meta;
type Story = StoryObj<typeof meta>;
export const PianoBeach: Story = { args: { site: "front" } };
export const NorthShore: Story = { args: { site: "north" } };
