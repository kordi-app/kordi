import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DataTable, DataTableScroll } from "./data-table";

const meta = { title: "Shared/DataTable", component: DataTable, tags: ["autodocs"] } satisfies Meta<typeof DataTable>;
export default meta;

export const Scrollable: StoryObj<typeof meta> = {
  render: () => (
    <DataTableScroll label="연주 기록 표 스크롤" className="max-w-xs">
      <DataTable className="min-w-[24rem] text-left text-sm">
        <caption className="sr-only">연주 기록</caption>
        <thead><tr><th scope="col">과제</th><th scope="col">모드</th><th scope="col">코드 성공</th></tr></thead>
        <tbody><tr><th scope="row">팝 발라드</th><td>자유 연주</td><td>4마디</td></tr></tbody>
      </DataTable>
    </DataTableScroll>
  ),
};
