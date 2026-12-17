import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, screen, within } from "storybook/test";
import VillageShop from "./village-shop";

const meta = {
  title: "Piano world/Yeoul Village/Shop",
  component: VillageShop,
  args: { owner: "guest", npc: "lumi", onClose: fn(), onTuned: fn() },
} satisfies Meta<typeof VillageShop>;
export default meta;

const greeting: StoryObj<typeof meta>["play"] = async ({ args, userEvent }) => {
  const dialog = await screen.findByRole("dialog");
  const lumi = args.npc === "lumi";
  await expect(dialog).toHaveAccessibleName(lumi ? /루미|Lumi/ : /모아|Moa/);
  await expect(dialog).toHaveAccessibleDescription(lumi ? /능력치|stat point/ : /HP.*FP/);
  await expect(within(dialog).getByRole("button", { name: /Google/ })).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect(args.onClose).toHaveBeenCalledOnce();
};

export const Lumi: StoryObj<typeof meta> = { play: greeting };
export const Moa: StoryObj<typeof meta> = { args: { npc: "apothecary" }, play: greeting };
