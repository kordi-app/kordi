import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { emptyFishingLedger } from "../../lib/neon-fishing";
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


const creekLedger = emptyFishingLedger();
export const CreekCollection: Story = {
  args: {
    site: "stream",
    now: Date.UTC(2026, 11, 7, 4),
    ledger: {
      ...creekLedger,
      basket: { ...creekLedger.basket, minnow: 3 },
      discovered: { minnow: 4, trout: 1 },
      donated: ["minnow"],
    },
    onDonate: fn(),
    onModel: fn(),
  },
};
