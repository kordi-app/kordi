import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { ChoiceField } from "./choice-field";
import { ListBox } from "./list-box";
import { RangeField } from "./range-field";

function EditorFields() {
  const [species, setSpecies] = useState("");
  const [object, setObject] = useState<string>();
  const [zoom, setZoom] = useState(100);

  return <div className="max-w-64 space-y-4">
    <ChoiceField label="Species" value={species} onChange={setSpecies} options={[
      { value: "", label: "None" },
      { label: "North shore", options: [{ value: "bass", label: "Bass" }] },
      { label: "Piano beach", options: [{ value: "ray", label: "Stingray" }] },
    ]} />
    <ListBox aria-label="Scene objects" placeholder="Pick an object" value={object} onValueChange={setObject}>
      <option value="tree">Tree</option>
      <option value="lamp">Lamp</option>
    </ListBox>
    <RangeField label="Zoom" value={zoom} min={50} max={200} step={5} unit="%" onChange={setZoom} />
  </div>;
}

const meta = {
  title: "Shared/Editor fields",
  component: EditorFields,
} satisfies Meta<typeof EditorFields>;
export default meta;

export const Keyboard: StoryObj<typeof meta> = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    const choice = canvas.getByRole("button", { name: "Species None" });
    choice.focus();
    await userEvent.keyboard("{ArrowDown}");
    const menu = await page.findByRole("menu", { name: "Species" });
    await expect(within(menu).getByRole("group", { name: "Piano beach" })).toBeVisible();
    await userEvent.keyboard("{End}{Enter}");
    await expect(choice).toHaveAccessibleName("Species Stingray");
    await waitFor(() => expect(choice).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}");
    await page.findByRole("menu", { name: "Species" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(choice).toHaveFocus());

    const objects = canvas.getByRole("listbox", { name: "Scene objects" });
    await expect(objects).toHaveValue("");
    await userEvent.selectOptions(objects, "lamp");
    await expect(objects).toHaveValue("lamp");
    await expect(canvas.getByRole("slider", { name: "Zoom" })).toHaveAttribute("aria-valuetext", "100%");
  },
};
