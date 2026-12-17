import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { expect, fn, screen, within } from "storybook/test";
import { CourseSelector } from "./course-selector";
import { ItemNotice } from "./item-notice";
import menu from "./world-menu.module.css";
import styles from "./course-hud.module.css";

function CourseDemo({ onSelect }: Pick<React.ComponentProps<typeof CourseSelector>, "onSelect">) {
  const [open, setOpen] = useState(false);
  const t = useTranslations("home.world");
  return <div className={menu.surface} style={{ position: "relative", height: 72 }}>
    <CourseSelector current="lagoon" rewards={["crown", "star-crown", "flame-crown"]}
      copy={{ close: t("close"), regions: t.raw("regions") }}
      open={open} onOpenChange={setOpen} onSelect={onSelect} />
  </div>;
}

const meta = {
  title: "Piano world/HUD/Jump stages",
  component: CourseDemo,
  args: { onSelect: fn() },
} satisfies Meta<typeof CourseDemo>;
export default meta;

export const ChooseStage: StoryObj<typeof meta> = {
  play: async ({ args, canvas, userEvent }) => {
    const trigger = canvas.getByRole("button");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = within(await screen.findByRole("dialog"));
    const stages = dialog.getAllByRole("listitem");
    await expect(stages).toHaveLength(6);
    await expect(within(stages[3]).getByRole("button")).toHaveAttribute("aria-current", "location");
    await expect(within(stages[4]).getByRole("button")).toBeDisabled();
    within(stages[1]).getByRole("button").focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onSelect).toHaveBeenCalledWith("night");
  },
};

export const ItemNotices: StoryObj<typeof meta> = {
  render: function Notices() {
    const t = useTranslations("home.world");
    return <div className={styles.stack}>
      {(["tide-crown", "gold-necklace", "moon-whale", "tide-sailor"] as const).map(item =>
        <div className={menu.surface} key={item}>
          <ItemNotice item={item} guest copy={{ necklaceGuestNote: t("necklaceGuestNote"), broochFound: t("broochFound") }} />
        </div>)}
    </div>;
  },
};
