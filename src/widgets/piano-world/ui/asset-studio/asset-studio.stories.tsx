import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { AssetStudio } from "./asset-studio";
import { COLLECTION_BY_SITE, SPECIES } from "../../lib/neon-fishing";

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
    const idle = await page.findByRole("menuitemradio", { name: "기본 자세" });
    await waitFor(() => expect(idle).toHaveFocus());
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
    const stream = within(gallery.getByRole("region", { name: "실로폰 다리 개울" }));
    await expect(stream.getAllByRole("listitem")).toHaveLength(COLLECTION_BY_SITE.stream.length);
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
    const navigation = within(canvas.getByRole("navigation", { name: "작업 공간" }));
    const equipment = within(canvas.getByRole("region", { name: "장착 조합" }));
    const headwear = equipment.getByRole("button", { name: /^머리장식 / });
    await expect(navigation.queryByRole("button", { name: /^왕관$/ })).not.toBeInTheDocument();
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
    await expect(navigation.getByRole("button", { name: "캐릭터·NPC" })).toHaveAttribute("aria-current", "page");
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
    await userEvent.click(canvas.getByRole("button", { name: "가로등 프리셋" }));
    await userEvent.click(await canvas.findByRole("button", { name: "네온 거리" }));
    await expect(canvas.getByRole("slider", { name: "높이" })).toHaveValue("4.5");
    canvas.getByRole("button", { name: "갓 형태 슬림 바" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    await userEvent.click(await page.findByRole("menuitemradio", { name: "랜턴" }));
    await expect(canvas.getByRole("img", { name: "가로등 미리보기 · 네온 거리 · 랜턴" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "캐릭터·NPC" }));
    await userEvent.click(canvas.getByRole("button", { name: "가로등 프리셋" }));
    await expect(canvas.getByRole("button", { name: "갓 형태 랜턴" })).toBeVisible();
  },
};

export const BuildProp: Story = {
  name: "빈 장면에서 소품 조립",
  globals: { locale: "ko" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "직접 조립" }));
    await expect(await canvas.findByText("도형을 추가해 만들어 보세요.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^원기둥$/ }));
    await userEvent.click(canvas.getByRole("button", { name: /^상자$/ }));
    const parts = within(canvas.getByRole("region", { name: "부품" }));
    await userEvent.click(parts.getByRole("button", { name: "다중 선택" }));
    await userEvent.click(parts.getByRole("button", { name: "원기둥 1" }));
    await userEvent.click(parts.getByRole("button", { name: "그룹으로 묶기" }));
    await expect(parts.getByRole("button", { name: "그룹 1" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(canvas.getByRole("button", { name: "실행 취소" }));
    await expect(parts.queryByRole("button", { name: "그룹 1" })).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "다시 실행" }));
    await expect(parts.getByRole("button", { name: "그룹 1" })).toBeVisible();
  },
};

export const AiPropDraft: Story = {
  name: "Codex 초안에서 직접 수정",
  globals: { locale: "ko" },
  args: {
    initialWorkshop: "ai",
    aiClient: {
      status: async () => "connected",
      generate: async () => ({
        ok: true,
        recipe: {
          version: 1, kind: "assembled-prop", title: "부두 랜턴", nodes: [
            { id: 1, kind: "part", shape: "cylinder", label: "황동 받침", color: "#ac7134", finish: "metal",
              transform: { position: [0,.1,0], rotation: [0,0,0], scale: [.7,.2,.7] } },
            { id: 2, kind: "part", shape: "sphere", label: "푸른 불빛", color: "#b1e2ff", finish: "glow",
              transform: { position: [0,.5,0], rotation: [0,0,0], scale: [.4,.65,.4] } },
          ],
        },
      }),
    },
  },
  play: async ({ canvas, userEvent }) => {
    const submit = await canvas.findByRole("button", { name: "3D 초안 만들기" });
    await expect(submit).toBeDisabled();
    await expect(await canvas.findByText("Codex 연결됨")).toBeVisible();
    canvas.getByRole("button", { name: "부두 랜턴" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("textbox", { name: "소품 설명" })).toHaveFocus();
    await expect(canvas.getByText("초안이 여기에 나타나요")).toBeVisible();
    await userEvent.click(submit);
    await expect(await canvas.findByRole("img", { name: "3D 미리보기 · 부두 랜턴" })).toBeVisible();
    await expect(canvas.getByRole("textbox", { name: "바꾸고 싶은 부분" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "직접 수정" }));
    await expect(await canvas.findByRole("heading", { name: "부두 랜턴" })).toHaveFocus();
    await expect(canvas.getByRole("button", { name: "황동 받침" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "실행 취소" }));
    await expect(await canvas.findByText("도형을 추가해 만들어 보세요.")).toBeVisible();
  },
};

export const WorkspaceNavigation: Story = {
  name: "작업 메뉴로 화면 이동",
  globals: { locale: "ko" },
  play: async ({ canvas, userEvent }) => {
    const menuToggle = canvas.queryByRole("button", { name: /^작업 메뉴/ });
    if (menuToggle) {
      menuToggle.focus();
      await userEvent.keyboard("{Enter}");
      await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
      canvas.getByRole("button", { name: "AI로 만들기" }).focus();
      await userEvent.keyboard("{Escape}");
      await expect(menuToggle).toHaveFocus();
      await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
      await userEvent.keyboard(" ");
    }
    const navigation = within(canvas.getByRole("navigation", { name: "작업 공간" }));
    const maps = navigation.getByRole("button", { name: "맵 전체" });
    maps.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("button", { name: /^맵 선택 / })).toBeVisible();
    if (menuToggle) {
      await expect(menuToggle).toHaveFocus();
      await expect(menuToggle).toHaveAccessibleName("작업 메뉴 맵 전체");
      await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
      await userEvent.keyboard("{Enter}");
    }
    await expect(maps).toHaveAttribute("aria-current", "page");
    navigation.getByRole("button", { name: "AI로 만들기" }).focus();
    await userEvent.keyboard("{Enter}");
    await expect(await canvas.findByRole("textbox", { name: "소품 설명" })).toBeVisible();
    if (menuToggle) await expect(menuToggle).toHaveAccessibleName("작업 메뉴 AI로 만들기");
  },
};

export const HallVegetation: Story = {
  name: "그랜드홀 Blender 식생 검수",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "월드 소품" }));
    await userEvent.click(canvas.getByRole("button", { name: /^모델 / }));
    await userEvent.click(await page.findByRole("menuitemradio", { name: "그랜드홀 식생과 지형 소품" }));
    const scene = within(canvas.getByRole("region", { name: "장면 객체" }));
    await expect(await scene.findByRole("option", { name: /Blender trees/ }, { timeout: 15_000 })).toBeInTheDocument();
    await expect(await scene.findByRole("option", { name: /Blender meadow and shrubs/ }, { timeout: 15_000 })).toBeInTheDocument();
    await expect(scene.queryByRole("option", { name: /Fallback trees|Fallback meadow/ })).not.toBeInTheDocument();
  },
};

export const AuthoredVenueProps: Story = {
  name: "네온·라운지 Blender 소품 검수",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    async function pick(label: RegExp, value: string) {
      await userEvent.click(canvas.getByRole("button", { name: label }));
      await userEvent.click(await page.findByRole("menuitemradio", { name: value }));
    }

    await userEvent.click(canvas.getByRole("button", { name: "월드 소품" }));
    await pick(/^배치 지역 /, "네온 거리");
    await pick(/^모델 /, "레코드숍 뒷골목·옥상");
    const scene = () => within(canvas.getByRole("region", { name: "장면 객체" }));
    await userEvent.type(scene().getByRole("searchbox"), "Rooftop furniture");
    await expect(await scene().findByRole("option", { name: /Turntable[_ ]housing/ }, { timeout: 15_000 })).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "작동 상태 표시" }));
    await expect(canvas.getByRole("button", { name: "작동 상태 표시" })).toHaveAttribute("aria-pressed", "true");

    await pick(/^모델 /, "네온 발판 시퀀서");
    await expect(await scene().findByRole("option", { name: /Neon_Sequencer_Bed/ }, { timeout: 15_000 })).toBeInTheDocument();
    await pick(/^모델 /, "네온 픽셀 벽화");
    await expect(await scene().findByRole("option", { name: /Neon_Mural_Bevel/ }, { timeout: 15_000 })).toBeInTheDocument();

    await pick(/^배치 지역 /, "라운지");
    await expect(await scene().findByRole("option", { name: /Jazz_Rhodes/ }, { timeout: 15_000 })).toBeInTheDocument();
    await expect(await scene().findByRole("option", { name: /Jazz_Record_Crate/ })).toBeInTheDocument();
  },
};

export const AuthoredLandmark: Story = {
  name: "지역 랜드마크 개별 검수",
  globals: { locale: "ko" },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "월드 소품" }));
    await userEvent.click(canvas.getByRole("button", { name: /^배치 지역 / }));
    await userEvent.click(await page.findByRole("menuitemradio", { name: "구름 건반" }));
    await expect(canvas.getByRole("img", { name: "3D 미리보기 · 구름 건반 차임" })).toBeVisible();
    const scene = within(canvas.getByRole("region", { name: "장면 객체" }));
    await expect(await scene.findByRole("option", { name: /Cloud_Chimes/ }, { timeout: 15_000 })).toBeInTheDocument();
  },
};
