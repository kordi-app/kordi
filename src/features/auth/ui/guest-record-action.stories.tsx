import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { GuestRecordAction } from "./guest-record-action";

const meta = {
  title: "Account/Save a guest record",
  component: GuestRecordAction,
  args: { next: "/ko/chord-quiz", remember: fn(() => true) },
} satisfies Meta<typeof GuestRecordAction>;
export default meta;

export const DismissWithoutSigningIn: StoryObj<typeof meta> = {
  play: async ({ canvas, args }) => {
    const trigger = canvas.getByRole("button", { name: /^(기록 저장|Save record)$/ });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await expect(await screen.findByRole("dialog")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(args.remember).not.toHaveBeenCalled();
  },
};
