import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn } from "storybook/test";
import { WorldReplaced } from "./world-replaced";

const meta = {
  title: "Piano world/Session handover",
  component: WorldReplaced,
  args: { onRejoin: fn() },
} satisfies Meta<typeof WorldReplaced>;
export default meta;

export const OtherDevice: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(/다른 기기|another device/i);
    await expect(args.onRejoin).not.toHaveBeenCalled();
    await userEvent.tab();
    await expect(canvas.getByRole("button")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onRejoin).toHaveBeenCalledOnce();
  },
};
