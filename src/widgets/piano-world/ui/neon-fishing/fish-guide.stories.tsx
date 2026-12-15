import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent } from "storybook/test";
import { emptyFishingLedger } from "../../lib/neon-fishing";
import menu from "../hud/world-menu.module.css";
import { FishGuide } from "./fish-guide";

const meta = {
  title: "Piano world/Fishing/Local species",
  component: FishGuide,
  decorators: [
    (Story) => (
      <div className={menu.surface} style={{ maxWidth: 400, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FishGuide>;
export default meta;
type Story = StoryObj<typeof meta>;
export const PianoBeach: Story = { args: { site: "front" } };
export const NorthShore: Story = { args: { site: "north" } };

export const Undiscovered: Story = {
  args: { site: "stream", ledger: emptyFishingLedger() },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/개울의 여울 · 곤충 미끼|Creek riffles · Insect/)).toBeVisible();
    const second = canvas.getByRole("button", { name: /미발견 2번|Undiscovered species 2$/ });
    second.focus();
    await userEvent.keyboard("{Enter}");
    await expect(second).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByText(/가라앉는 먹이|Sinking morsel/)).toBeVisible();
    await expect(canvas.queryByText(/붕어|Crucian/)).toBeNull();
  },
};

export const MantaRay: Story = {
  args: { site: "front", initialFish: "mantaRay", now: Date.UTC(2026, 6, 7, 4) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: /27종|27 species/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: /^(만타가오리|Manta Ray)$/ })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByText(/출현 확률|Spawn chance/)).toBeVisible();
    await expect(canvas.getByText(/1\.4~2\.1초|1\.4.*2\.1s/)).toBeVisible();
  },
};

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
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/수족관에 전시돼요|aquarium on the way/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: /^기증 완료$|^Donated$/ })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: /모형 만들기|Trade three for a model/ })).toBeEnabled();
  },
};

export const LastCatchSelected: Story = {
  args: { ...CreekCollection.args, site: "stream", initialFish: "trout" },
  play: async ({ canvas }) => {
    const trout = canvas.getByRole("button", { name: /^(송어|Trout)$/ });
    const minnow = canvas.getByRole("button", { name: /^(피라미|Minnow)$/ });
    await expect(trout).toHaveAttribute("aria-pressed", "true");
    minnow.focus();
    await userEvent.keyboard("{Enter}");
    await expect(minnow).toHaveAttribute("aria-pressed", "true");
  },
};
