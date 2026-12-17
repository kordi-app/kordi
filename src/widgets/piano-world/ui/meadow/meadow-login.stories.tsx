import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen, within } from "storybook/test";
import { MeadowLoginPanel } from "../interaction-panels";

const meta = {
  title: "Piano world/Windflower Meadow/Gate",
  component: MeadowLoginPanel,
  args: { onClose: fn() },
} satisfies Meta<typeof MeadowLoginPanel>;
export default meta;

export const Guest: StoryObj<typeof meta> = {
  play: async ({ args, userEvent }) => {
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText(/바람꽃 초원|Windflower Meadow/)).toBeVisible();
    const login = dialog.getByRole("button", { name: /Google/ });
    login.focus();
    await userEvent.tab();
    await expect(dialog.getByRole("button", { name: /돌아가기|Go back/ })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onClose).toHaveBeenCalled();
  },
};
