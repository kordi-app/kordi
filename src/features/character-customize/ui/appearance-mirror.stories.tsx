import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen, userEvent } from "storybook/test";
import { DEFAULT_APPEARANCE } from "@/entities/character";
import { AppearanceMirror } from "./appearance-mirror";

const meta = {
  title: "Features/CharacterCustomize/Styling mirror",
  component: AppearanceMirror,
  args: { guest: { appearance: DEFAULT_APPEARANCE, save: fn() }, onClose: fn() },
} satisfies Meta<typeof AppearanceMirror>;
export default meta;

export const TryAndApply: StoryObj<typeof meta> = {
  play: async ({ args }) => {
    const apply = await screen.findByRole("button", { name: /외형 적용|Apply look/i });
    await expect(apply).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /민트|Mint/i }));
    await userEvent.click(screen.getByRole("button", { name: /웃는 눈|Smil/i }));
    await userEvent.click(apply);
    await expect(args.guest?.save).toHaveBeenCalledWith({ ...DEFAULT_APPEARANCE, body: "mint", face: "smile" });
  },
};
