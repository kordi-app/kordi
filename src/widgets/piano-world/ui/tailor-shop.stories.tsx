import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DEFAULT_APPEARANCE } from "@/entities/character";
import { emptyFishingLedger } from "../lib/neon-fishing";
import { TailorShop } from "./tailor-shop";

const meta = {
  title: "Piano world/Tide and Thread",
  component: TailorShop,
  args: { owner: "storybook-tailor", appearance: DEFAULT_APPEARANCE, snapshot: { ledger: emptyFishingLedger() }, onClose: () => {} },
} satisfies Meta<typeof TailorShop>;
export default meta;
export const WindowShopping: StoryObj<typeof meta> = {};
