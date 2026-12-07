import { describe, expect, it } from "vitest";
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial } from "three";
import { SceneEditor, fitDistance } from "./scene-editor";

describe("studio scene editor", () => {
  it("fits a scene's bounds in both landscape and portrait viewports", () => {
    const vertical = 17 * Math.PI / 180;
    const landscape = fitDistance(5, 34, 1.8);
    const portrait = fitDistance(5, 34, 0.7);
    const horizontal = Math.atan(Math.tan(vertical) * 0.7);
    expect(Math.asin(5 / landscape)).toBeLessThan(vertical);
    expect(Math.asin(5 / portrait)).toBeLessThan(horizontal);
    expect(portrait).toBeGreaterThan(landscape);
  });

  it("tracks the whole hierarchy and keeps edits after scene animation", () => {
    const root = new Group();
    root.name = "Region";
    const house = new Mesh(new BoxGeometry());
    house.name = "House";
    house.position.set(1, 2, 3);
    root.add(house);
    const editor = new SceneEditor();
    expect(editor.scan(root)?.map((row) => row.path)).toEqual(["Region", "Region / House"]);
    expect(editor.scan(root)).toBeNull();
    const item = { id: house.uuid };
    const initial = editor.values(item)!;
    editor.set(item, { position: [4, 5, 6], rotation: [0, 45, 0], scale: [2, 1, 1] });
    house.position.set(0, 0, 0);
    editor.apply();
    expect(house.position.toArray()).toEqual([4, 5, 6]);
    expect(editor.frame(item)?.center).toEqual([4, 5, 6]);
    editor.reset(item);
    expect(editor.values(item)).toEqual(initial);
  });

  it("edits and frames only the requested instance in a batch", () => {
    const root = new Group();
    const trees = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
    const original = new Matrix4().makeTranslation(8, 0, 0);
    trees.setMatrixAt(1, original);
    root.add(trees);
    const editor = new SceneEditor();
    expect(editor.scan(root)?.[1].instances).toBe(2);
    const item = { id: trees.uuid, instance: 1 };
    editor.set(item, { ...editor.values(item)!, position: [11, 1, 2] });
    expect(editor.frame(item)?.center).toEqual([11, 1, 2]);
    expect(editor.values({ ...item, instance: 0 })?.position).toEqual([0, 0, 0]);
    editor.reset(item);
    const restored = new Matrix4();
    trees.getMatrixAt(1, restored);
    expect(restored.equals(original)).toBe(true);
  });
});
