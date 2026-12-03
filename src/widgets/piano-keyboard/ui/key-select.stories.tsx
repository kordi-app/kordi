import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen } from "storybook/test";
import { ALL_KEYS } from "@/shared/lib/music";
import { KeySelect } from "./key-select";

const meta = {
  title: "Widgets/PianoKeyboard/KeySelect",
  component: KeySelect,
  tags: ["autodocs"],
  args: { value: null, onChange: fn(), label: "조성", autoLabel: "자동" },
} satisfies Meta<typeof KeySelect>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No key chosen — chords use chart-default spellings. */
export const Auto: Story = {
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "조성 자동" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const menu = screen.getByRole("menu", { name: "조성" });
    await expect(menu.scrollHeight).toBeGreaterThan(menu.clientHeight);
    await expect(menu).toHaveStyle({ scrollbarWidth: "thin", scrollbarGutter: "stable" });
    await expect(screen.getByRole("menuitemradio", { name: "자동" })).toBeChecked();
    await userEvent.keyboard("{End}");
    await expect(screen.getByRole("menuitemradio", { name: "B minor" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect(trigger).toHaveFocus();
  },
};

export const KeySelected: Story = {
  args: { value: ALL_KEYS.find((k) => k.root === 2 && k.mode === "minor") ?? null },
};
