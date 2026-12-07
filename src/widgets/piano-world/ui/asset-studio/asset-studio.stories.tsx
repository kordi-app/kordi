import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { AssetStudio } from "./asset-studio";
import { SPECIES } from "../../lib/neon-fishing";

const meta = {
  id: "kordi-asset-studio",
  title: "Kordi/3D 검수실",
  component: AssetStudio,
  parameters: { layout: "fullscreen", controls: { disable: true } },
} satisfies Meta<typeof AssetStudio>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ControlsCheck: Story = {
  name: "검수실 조작 테스트",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const motion = canvas.getByRole("button", { name: /^동작 / });
    motion.focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(await page.findByRole("menuitemradio", { name: "기본 자세" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await expect(motion).toHaveAccessibleName("동작 달리기");
    await waitFor(() => expect(motion).toHaveFocus());
    const frame = canvas.getByRole("slider", { name: "프레임" });
    canvas.getByRole("button", { name: "다음 프레임" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(frame).toHaveValue("2");
    await userEvent.click(canvas.getByRole("button", { name: "후면" }));
    await expect(canvas.getByRole("slider", { name: "좌우 회전" })).toHaveValue("180");
    await userEvent.click(canvas.getByRole("button", { name: "야간" }));
    await expect(canvas.getByRole("button", { name: "야간" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "생물" }));
    await userEvent.click(canvas.getByRole("button", { name: /^물고기 도감/ }));
    const gallery = within(canvas.getByRole("region", { name: "물고기 도감" }));
    await expect(gallery.getAllByRole("listitem")).toHaveLength(SPECIES.length);
    await userEvent.click(gallery.getByRole("button", { name: "점박이 가오리" }));
    await expect(canvas.getByRole("img", { name: /점박이 가오리/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "동작 헤엄치기" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "다음 프레임" }));
    await expect(canvas.getByRole("slider", { name: "프레임" })).toHaveValue("2");
  },
};

export const CrownPreview: Story = {
  name: "머리장식에서 왕관 검수",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const library = within(canvas.getByRole("region", { name: "에셋 라이브러리" }));
    const equipment = within(canvas.getByRole("region", { name: "장착 조합" }));
    const headwear = equipment.getByRole("button", { name: /^머리장식 / });
    await expect(library.queryByRole("button", { name: /^왕관$/ })).not.toBeInTheDocument();
    await expect(equipment.queryByRole("button", { name: "왕관만 보기" })).not.toBeInTheDocument();

    await userEvent.click(headwear);
    await userEvent.click(await page.findByRole("menuitemradio", { name: "우주의 왕관" }));
    const toggle = equipment.getByRole("button", { name: "왕관만 보기" });
    await expect(canvas.getByRole("heading", { name: "Kordi" })).toBeVisible();
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    await expect(toggle).toHaveFocus();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("heading", { name: "우주의 왕관" })).toBeVisible();
    await expect(library.getByRole("button", { name: "캐릭터·NPC" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.keyboard(" ");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(headwear).toHaveAccessibleName("머리장식 우주의 왕관");
    await expect(canvas.getByRole("heading", { name: "Kordi" })).toBeVisible();

    await userEvent.click(toggle);
    await userEvent.click(headwear);
    await userEvent.click(await page.findByRole("menuitemradio", { name: "베레모" }));
    await expect(equipment.queryByRole("button", { name: "왕관만 보기" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("heading", { name: "Kordi" })).toBeVisible();
  },
};

export const CatMotion: Story = {
  name: "피아노 고양이 동작",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "생물" }));
    await userEvent.click(canvas.getByRole("button", { name: /^모델 / }));
    await userEvent.click(await page.findByRole("menuitemradio", { name: "피아노 고양이" }));
    await userEvent.click(canvas.getByRole("button", { name: "동작 걷기" }));
    await userEvent.click(await page.findByRole("menuitemradio", { name: "앉기" }));
    await expect(canvas.getByRole("button", { name: "동작 앉기" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "일시정지" }));
    await expect(canvas.getByRole("button", { name: "재생" })).toBeVisible();
  },
};

export const LampWorkshopFlow: Story = {
  name: "가로등 만들기",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "소품 제작" }));
    await userEvent.click(canvas.getByRole("button", { name: "네온 거리" }));
    await expect(canvas.getByRole("slider", { name: "높이" })).toHaveValue("4.5");
    canvas.getByRole("button", { name: "갓 형태 슬림 바" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.click(await page.findByRole("menuitemradio", { name: "랜턴" }));
    await expect(canvas.getByRole("img", { name: "가로등 미리보기 · 네온 거리 · 랜턴" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "에셋 검수" }));
    await userEvent.click(canvas.getByRole("button", { name: "소품 제작" }));
    await expect(canvas.getByRole("button", { name: "갓 형태 랜턴" })).toBeVisible();
  },
};
