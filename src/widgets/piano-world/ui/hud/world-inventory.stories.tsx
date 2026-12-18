import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useMessages } from "next-intl";
import { useRef, useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_APPEARANCE, type Appearance } from "@/entities/character";
import { StatusStack } from "./status";
import { WorldInventory } from "./world-inventory";
import { WorldShortcuts } from "./world-shortcuts";

type Props = React.ComponentProps<typeof WorldInventory>;

function InventoryDemo(props: Props) {
  const [open, setOpen] = useState(props.open);
  const [appearance, setAppearance] = useState<Appearance>({ ...DEFAULT_APPEARANCE, hat: "crown", pet: "moon-whale" });
  const focus = useRef<HTMLElement | null>(null);
  return <WorldInventory {...props} profile={{ ...props.profile, appearance }} open={open} returnFocus={focus}
    guest={{ appearance, unlocked: ["crown", "moon-whale"], onEquip: setAppearance }}
    onOpenChange={(next, trigger) => { if (next) focus.current = trigger ?? null; setOpen(next); }} />;
}

const meta = {
  title: "Piano world/HUD/Inventory",
  component: WorldInventory,
  args: { owner: "guest", profile: { name: "Kordi", appearance: DEFAULT_APPEARANCE }, open: "inventory", disabled: false, closeLabel: "Close", returnFocus: { current: null }, onOpenChange: fn() },
  render: args => <InventoryDemo {...args} />,
} satisfies Meta<typeof WorldInventory>;
export default meta;

export const ItemBag: StoryObj<typeof meta> = {
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText(/노트는 로그인 후 이용|Sign in to use Notes/)).toBeVisible();
    const height = dialog.offsetHeight;
    const outfits = within(dialog).getByRole("tab", { name: /의상|Outfits/i });
    outfits.focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    const items = await within(dialog).findByRole("tabpanel", { name: /아이템|Items/i });
    await expect(within(items).getByRole("button", { name: /달고래|Whale/i })).toBeVisible();
    await expect(within(items).getByRole("button", { name: /왕관|Crown/i })).toBeVisible();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    const pets = within(await within(dialog).findByRole("tabpanel", { name: /펫|Pets/i }));
    const whale = pets.getByRole("button", { name: /달고래|Whale/i });
    await expect(whale).toHaveAttribute("aria-pressed", "true");
    await expect(within(whale).getByText(/장착 중|Equipped/i)).toBeVisible();
    await userEvent.click(whale);
    await expect(whale).toHaveAttribute("aria-pressed", "false");
    await expect(within(whale).queryByText(/장착 중|Equipped/i)).toBeNull();
    await userEvent.click(within(dialog).getByRole("tab", { name: /무기|Weapons/i }));
    const weapons = within(await within(dialog).findByRole("tabpanel", { name: /무기|Weapons/i }));
    await expect(weapons.getByText(/카덴스|Cadence/i)).toBeVisible();
    await expect(weapons.getByText(/장착 중|Equipped/i)).toBeVisible();
    await expect(dialog.offsetHeight).toBe(height);
  },
};

export const ControlsHelp: StoryObj<typeof meta> = {
  args: { open: null },
  play: async ({ canvas }) => {
    const menu = canvas.getByRole("button", { name: /월드 메뉴|World menu/i });
    await userEvent.click(menu);
    const help = canvas.getByRole("button", { name: /도움말|Help/i });
    await expect(help).toHaveAttribute("aria-keyshortcuts", "H");
    help.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = within(await screen.findByRole("dialog"));
    const keyboard = dialog.getByRole("tab", { name: /키보드|Keyboard/i });
    await userEvent.click(keyboard);
    await waitFor(() => expect(dialog.getByText("Shift", { exact: true })).toBeVisible());
    await userEvent.keyboard("{ArrowRight}{Enter}");
    await waitFor(() => expect(dialog.getByRole("tabpanel", { name: /터치|Touch/i })).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(menu).toHaveFocus());
  },
};

export const Equipped: StoryObj<typeof meta> = {
  args: { open: "equipment" },
  play: async () => {
    const slots = await screen.findByRole("region", { name: /장착 슬롯|Equipped gear/i });
    await expect(within(slots).getByText(/카덴스|Cadence/i)).toBeVisible();
    await expect(within(slots).getByText(/공격 속도|Attack speed/i)).toBeVisible();
    await expect(within(slots).getByText(/^(보통|Normal)$/i)).toBeVisible();
    await expect(within(slots).getByText(/기본 낚싯대|Starter fishing rod/i)).toBeVisible();
    const hat = within(slots).getByRole("button", { name: /왕관|Crown/i });
    await expect(hat).toHaveTextContent(/왕관|Crown/i);
    await expect(screen.queryByRole("tablist")).toBeNull();
  },
};

export const Shortcuts: StoryObj<typeof meta> = {
  args: { open: null },
  play: async ({ canvas }) => {
    const menu = canvas.getByRole("button", { name: /월드 메뉴|World menu/i });
    menu.focus();
    await userEvent.keyboard("{Enter}{Tab}");
    await expect(canvas.getByRole("button", { name: /인벤토리|Inventory/i })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await expect(menu).toHaveFocus();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(menu);
    const guide = canvas.getByRole("button", { name: /도감|Guide/i });
    await expect(guide).toHaveAttribute("aria-keyshortcuts", "B");
    guide.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = within(await screen.findByRole("dialog"));
    const pond = await dialog.findByRole("tab", { name: /호수|Pond/i });
    await userEvent.click(pond);
    await waitFor(() => expect(dialog.getByRole("heading", { name: /폭포 정상 호수|Harp Falls Pond/i })).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(menu).toHaveFocus());
  },
};

export const Walking: StoryObj<typeof meta> = {
  args: { open: null },
  render: function WalkingDemo(args) {
    const { home } = useMessages();
    return <WorldShortcuts moving>
      <StatusStack info={{ status: "online", channel: 1, online: 1, others: [], regionCounts: {} }}
        owner={args.owner} copy={home.world} />
      <InventoryDemo {...args} />
    </WorldShortcuts>;
  },
};

export const GuestStats: StoryObj<typeof meta> = {
  args: { open: null },
  play: async ({ canvas }) => {
    const menu = canvas.getByRole("button", { name: /월드 메뉴|World menu/i });
    await userEvent.click(menu);
    const trigger = canvas.getByRole("button", { name: /능력치|Stats/i });
    await expect(trigger).toHaveAttribute("aria-keyshortcuts", "C");
    await userEvent.click(trigger);
    const dialog = within(await screen.findByRole("dialog"));
    await expect(dialog.getByText("Lv. 1")).toBeVisible();
    await expect(dialog.getByText("8–12")).toBeVisible();
    await expect(dialog.getByText("5%")).toBeVisible();
    await expect(dialog.getByText("18–22")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /생명력 올리기|Increase Vigor/i })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};
