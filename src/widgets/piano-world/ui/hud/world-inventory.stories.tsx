import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useRef, useState } from "react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import type { Appearance } from "@/entities/character";
import { WorldInventory } from "./world-inventory";

type Props = React.ComponentProps<typeof WorldInventory>;

function InventoryDemo(props: Props) {
  const [open, setOpen] = useState(props.open);
  const [appearance, setAppearance] = useState<Appearance>({
    body: "mint", hat: "crown", face: "smile", accessory: null, pet: "moon-whale",
  });
  const focus = useRef<HTMLElement | null>(null);
  return <div className="grid min-h-[80dvh] place-items-center bg-[#bacda0]">
    <WorldInventory {...props} open={open} returnFocus={focus} guest={{
      appearance, unlocked: ["crown", "moon-whale"], onEquip: setAppearance,
    }} onOpenChange={(next, trigger) => {
      if (next) focus.current = trigger ?? null;
      setOpen(next);
    }} />
  </div>;
}

const meta = {
  title: "Piano world/HUD/Field gear notebook",
  component: WorldInventory,
  args: { owner: "storybook-field-gear", open: true, disabled: false, closeLabel: "Close inventory", returnFocus: { current: null }, onOpenChange: fn() },
  render: (args) => <InventoryDemo {...args} />,
} satisfies Meta<typeof WorldInventory>;
export default meta;

export const ChangeEquipment: StoryObj<typeof meta> = {
  play: async () => {
    const slots = await screen.findByRole("region", { name: /장착 슬롯|Equipped gear/i });
    const rod = within(slots).getByText(/기본 낚싯대|Starter fishing rod/i);
    await expect(rod).toBeVisible();
    const [body, face] = within(slots).getAllByRole("button").slice(-2);
    await expect(body).toHaveAccessibleName(/몸 색|body colou?r/i);
    await expect(face).toHaveAccessibleName(/얼굴|face/i);
    await expect(rod.parentElement?.nextElementSibling).toBe(body);
    const category = await screen.findByRole("button", { name: /^(펫|Pet)$/ });
    await userEvent.click(category);
    const pet = within(screen.getByRole("region", { name: /^(펫|Pet)$/ })).getByRole("button", { name: /달고래|Whale/i });
    await expect(pet).toHaveAttribute("aria-pressed", "true");
    pet.focus();
    await userEvent.keyboard("{Enter}");
    await expect(pet).toHaveAttribute("aria-pressed", "false");
  },
};

export const EmptyFishBasket: StoryObj<typeof meta> = {
  args: { owner: "storybook-empty-fish-basket" },
  play: async () => {
    const gear = await screen.findByRole("tab", { name: /^(장비|Gear)$/ });
    const dialog = screen.getByRole("dialog");
    const gearHeight = dialog.offsetHeight;
    gear.focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    const basket = await screen.findByRole("tabpanel", { name: /^(어망|Fish basket)$/ });
    await expect(await within(basket).findByText(/^(어망이 비었어요|Basket is empty)$/)).toBeVisible();
    await expect(within(basket).getByRole("status")).toHaveTextContent(/^(총 0마리|0 fish total)$/);
    await expect(dialog.offsetHeight).toBe(gearHeight);
  },
};
