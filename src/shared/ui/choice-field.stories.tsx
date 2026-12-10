import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { ChoiceField } from "./choice-field";

function Demo({ disabled }: { disabled: boolean }) {
  const [value, setValue] = useState("recent");
  return <ChoiceField label="등록 순서" value={value} onChange={setValue} disabled={disabled}
    options={[{ value: "recent", label: "최근 등록순" }, { value: "oldest", label: "오래된 등록순" }]} inline />;
}
const meta = { title: "Shared/ChoiceField", component: Demo, args: { disabled: false } } satisfies Meta<typeof Demo>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const Disabled: StoryObj<typeof meta> = { args: { disabled: true } };
