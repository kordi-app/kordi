import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AdminNavigation } from "./admin-navigation";
import "./admin.css";

const meta = {
  title: "Admin/Navigation",
  component: AdminNavigation,
  decorators: [Story => <div className="kordi-ops"><div className="kordi-ops-workspace"><Story /></div></div>],
} satisfies Meta<typeof AdminNavigation>;
export default meta;
export const Dashboard: StoryObj<typeof meta> = { args: { current: "/" } };
export const Studio: StoryObj<typeof meta> = { args: { current: "/studio" } };
