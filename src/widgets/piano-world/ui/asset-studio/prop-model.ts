import { ConeGeometry, CylinderGeometry, Group, LatheGeometry, Vector2, MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Transform, XYZ } from "./scene-editor";
import type { PropNode, PropPart, PropRecipe, PropGeometry } from "./prop-recipe";

export const radians = (value: XYZ) => value.map(MathUtils.degToRad) as XYZ;

export function partGeometry(part: PropGeometry) {
  switch (part.shape) {
    case "lathe": {
      const points = part.profile.map(([radius, height]) => new Vector2(radius, height));
      return new LatheGeometry([...points, points[0]], part.segments);
    }
    case "box": return new RoundedBoxGeometry(1, 1, 1, 2, .042);
    case "cylinder": return new CylinderGeometry(.5, .5, 1, 28);
    case "sphere": return new SphereGeometry(.5, 28, 18);
    case "cone": return new ConeGeometry(.5, 1, 28);
    case "ring": return new TorusGeometry(.38, .12, 14, 36);
  }
}

export function partMaterial({ color, finish }: Pick<PropPart, "color" | "finish">) {
  return new MeshStandardMaterial({
    name: finish,
    color,
    metalness: finish === "metal" ? .67 : .03,
    roughness: finish === "matte" ? .68 : .33,
    emissive: finish === "glow" ? color : "#000000",
    emissiveIntensity: finish === "glow" ? 1.45 : 0,
  });
}

export function setPropTransform(group: Group, { position, rotation, scale }: Transform) {
  group.position.set(...position);
  group.rotation.set(...radians(rotation));
  group.scale.set(...scale);
}

export function buildPropObject(recipe: PropRecipe): Group {
  const model = new Group();
  model.name = recipe.title || "Kordi prop";
  model.userData.propRecipe = recipe;
  function add(node: PropNode, parent: Group) {
    const group = new Group();
    group.name = node.label;
    group.userData.propNodeId = node.id;
    setPropTransform(group, node.transform);
    parent.add(group);
    if (node.kind === "group") node.children.forEach((child) => add(child, group));
    else {
      const part = new Mesh(partGeometry(node), partMaterial(node));
      part.name = node.shape;
      group.add(part);
    }
  }
  recipe.nodes.forEach((node) => add(node, model));
  return model;
}
