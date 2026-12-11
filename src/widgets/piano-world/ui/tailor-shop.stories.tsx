import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, screen, userEvent, within } from "storybook/test";
import { DEFAULT_APPEARANCE } from "@/entities/character";
import { emptyFishingLedger } from "../lib/neon-fishing";
import { TailorShop } from "./tailor-shop";

const meta = {
  title: "Piano world/Tide and Thread",
  component: TailorShop,
  args: { owner: "storybook-tailor", appearance: DEFAULT_APPEARANCE, snapshot: { ledger: emptyFishingLedger() }, onClose: () => {} },
} satisfies Meta<typeof TailorShop>;
export default meta;
export const WindowShopping: StoryObj<typeof meta> = {
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: /파도실 재단소|Tide & Thread/ });
    const initialHeight = dialog.offsetHeight;
    const headwear = within(dialog).getByRole("button", { name: /^(머리장식|Headwear)$/ });
    headwear.focus();
    await userEvent.keyboard("{Enter}");
    await expect(headwear).toHaveAttribute("aria-pressed", "true");
    await expect(within(dialog).getByRole("region", { name: /^(머리장식|Headwear)$/ })).toBeVisible();
    await expect(dialog.offsetHeight).toBe(initialHeight);
  },
};

export const MemberWallet: StoryObj<typeof meta> = {
  args: { owner: "member:storybook", snapshot: { ledger: { ...emptyFishingLedger(), coins: 1_000_000_000 } } },
  play: async () => {
    const balance = await screen.findByRole("img", { name: /^1,000,000,000 (노트|Notes)$/ });
    await expect(balance).toHaveTextContent("1,000,000,000");
    const purchase = screen.getByRole("button", { name: /구매하고 장착|Buy and equip/i });
    await expect(within(purchase).getByRole("img", { name: /^200 (노트|Notes)$/ })).toBeVisible();
    await expect(purchase).not.toHaveTextContent(/노트|Notes/i);
  },
};
