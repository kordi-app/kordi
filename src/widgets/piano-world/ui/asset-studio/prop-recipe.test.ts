import { Box3, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { disposeGeneratedModel } from "./model-export";
import { buildPropObject } from "./prop-model";
import {
  addPropPart, canGroupProp, changeProp, deletePropNodes, groupPropNodes, newPropHistory, newPropRecipe,
  normalizePropAxis, parsePropRecipe, redoProp, replacePropNode, undoProp,
} from "./prop-recipe";

function parts() {
  const post = addPropPart(newPropRecipe(), "cylinder", "Post")!;
  const shade = addPropPart(post.recipe, "box", "Shade")!;
  const recipe = replacePropNode(shade.recipe, post.id, (node) => ({
    ...node, transform: { position: [0, 1.3, 0], rotation: [5, 0, 20], scale: [.2, 2.6, .2] },
  }));
  return { recipe, post: post.id, shade: shade.id };
}

describe("new prop authoring", () => {
  it("preserves world-space meshes when siblings are grouped, including scale and rotation", () => {
    const { recipe, post, shade } = parts();
    const grouped = groupPropNodes(recipe, [shade, post], "Streetlamp")!;
    const before = buildPropObject(recipe);
    const after = buildPropObject(grouped.recipe);
    try {
      expect(grouped.recipe.nodes).toHaveLength(1);
      for (const id of [post, shade]) {
        const a = before.getObjectByProperty("name", id === post ? "Post" : "Shade")!;
        const b = after.getObjectByProperty("name", a.name)!;
        expect(b.getWorldPosition(new Vector3()).distanceTo(a.getWorldPosition(new Vector3()))).toBeLessThan(1e-6);
        b.matrixWorld.elements.forEach((value, index) => expect(value).toBeCloseTo(a.matrixWorld.elements[index], 10));
      }
      expect(parsePropRecipe(JSON.stringify(grouped.recipe))).toEqual(grouped.recipe);
    } finally {
      disposeGeneratedModel(before);
      disposeGeneratedModel(after);
    }
  });

  it("doesn't group items across parents or accept duplicate selection ids", () => {
    const { recipe, post, shade } = parts();
    const group = groupPropNodes(recipe, [post, shade], "Base assembly")!;
    const extra = addPropPart(group.recipe, "sphere", "Bolt")!;
    expect(canGroupProp(extra.recipe, [post, extra.id])).toBe(false);
    expect(canGroupProp(extra.recipe, [extra.id, extra.id])).toBe(false);
  });

  it("supports undo and redo, clearing redo when a new edit is made", () => {
    const { recipe, post } = parts();
    const history = changeProp(newPropHistory(), recipe);
    const removed = changeProp(history, deletePropNodes(recipe, [post]));
    expect(undoProp(removed).recipe).toBe(recipe);
    expect(redoProp(undoProp(removed)).recipe).toBe(removed.recipe);
    expect(changeProp(undoProp(removed), newPropRecipe()).redo).toHaveLength(0);
  });

  it("rejects invalid numeric data, colors and duplicate ids from JSON", () => {
    const { recipe } = parts();
    const altered = { ...recipe, nodes: [{ ...recipe.nodes[0], color: "#xyzxyz" }] };
    expect(parsePropRecipe(JSON.stringify(altered))).toBeNull();
    expect(parsePropRecipe(JSON.stringify({ ...recipe, nodes: [recipe.nodes[0], recipe.nodes[0]] }))).toBeNull();
    expect(normalizePropAxis("scale", -10)).toBe(.04);
    expect(normalizePropAxis("rotation", 270)).toBe(-90);
  });
});

it("builds an open shade with an inside wall and preserves its opening when resized", () => {
  const shade = { kind: "part", id: 9, label: "Shade", shape: "lathe", finish: "metal", color: "#94805a",
    segments: 32, profile: [[.12,.22],[.4,-.2],[.38,-.2],[.1,.22]],
    transform: { position: [0,0,0], rotation: [0,0,0], scale: [1,1,1] } };
  const recipe = parsePropRecipe(JSON.stringify({ ...newPropRecipe(), nodes: [shade] }))!;
  const reduced = replacePropNode(recipe, 9, node => ({ ...node, transform: { ...node.transform, scale: [1,.8,1] } }));
  const models = [buildPropObject(recipe), buildPropObject(reduced)];
  try {
    const sizes = models.map(model => {
      model.updateMatrixWorld();
      const fromBelow = (radius: number) => new Raycaster(new Vector3(radius,-1,.01), new Vector3(0,1,0)).intersectObject(model);
      expect(fromBelow(0)).toHaveLength(0);
      expect(fromBelow(.25).length).toBeGreaterThan(0);
      return new Box3().setFromObject(model).getSize(new Vector3());
    });
    expect(sizes[1].y / sizes[0].y).toBeCloseTo(.8);
    expect(sizes[1].x).toBe(sizes[0].x);
    expect(sizes[1].z).toBe(sizes[0].z);
  } finally {
    models.forEach(disposeGeneratedModel);
  }
});
