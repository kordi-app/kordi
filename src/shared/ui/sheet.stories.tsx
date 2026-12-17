import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "./button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";

const meta = {
  title: "Shared/Sheet",
  component: SheetContent,
  tags: ["autodocs"],
  args: { side: "right" },
  argTypes: { side: { control: "inline-radio", options: ["top", "right", "bottom", "left"] } },
  render: (args) => (
    <Sheet defaultOpen>
      <SheetTrigger render={<Button variant="outline" />}>설정 열기</SheetTrigger>
      <SheetContent {...args}>
        <SheetHeader>
          <SheetTitle>연습 설정</SheetTitle>
          <SheetDescription>난이도와 코드 종류를 고르세요.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
} satisfies Meta<typeof SheetContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Right: Story = {};
export const Bottom: Story = { args: { side: "bottom" } };

export const NonModal: Story = {
  name: "목록과 함께 쓰는 서랍",
  args: { showOverlay: false },
  render: args => (
    <Sheet defaultOpen modal={false} disablePointerDismissal>
      <SheetTrigger render={<Button variant="outline" />}>검수 열기</SheetTrigger>
      <SheetContent {...args}>
        <SheetHeader>
          <SheetTitle>에셋 검수</SheetTitle>
          <SheetDescription>서랍을 연 채 목록을 탐색할 수 있습니다.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};
