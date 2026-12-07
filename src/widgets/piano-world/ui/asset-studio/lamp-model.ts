import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group, LatheGeometry, Mesh,
  MeshStandardMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { LAMP_COLORS, type LampRecipe } from "./lamp-recipe";

const FINISH = {
  hall: { frame: "#323c38", trim: "#c49a56", dark: "#26302c", sole: "#6a7067" },
  neon: { frame: "#303d50", trim: "#9aabc0", dark: "#18232e", sole: "#55647a" },
};

type Point = [number, number, number];
const vertical = new Vector3(0, 1, 0);
const turn = Math.PI / 4;
const ringGeometry = (radius: number, thickness: number) => new TorusGeometry(radius, thickness, 10, 32).rotateX(-Math.PI / 2);

function attach(owner: Group, name: string, geometry: BufferGeometry, material: Material, x: number, y: number, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  owner.add(mesh);
  return mesh;
}

function column(owner: Group, name: string, material: Material, top: number, bottom: number, y0: number, y1: number, x = 0, sides = 20) {
  return attach(owner, name, new CylinderGeometry(top, bottom, y1 - y0, sides), material, x, (y0 + y1) / 2);
}

function box(owner: Group, name: string, material: Material, size: Point, at: Point, bevel = 0.018) {
  return attach(owner, name, new RoundedBoxGeometry(...size, 2, bevel), material, ...at);
}

function curve(owner: Group, name: string, material: Material, radius: number, points: Point[]) {
  const spline = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return attach(owner, name, new TubeGeometry(spline, 22, radius, 10, false), material, 0, 0);
}

function beam(owner: Group, name: string, material: Material, from: Point, to: Point, width: number, depth: number) {
  const start = new Vector3(...from), end = new Vector3(...to), along = end.clone().sub(start);
  const center = start.lerp(end, 0.5);
  const mesh = box(owner, name, material, [width, along.length() + 0.022, depth], center.toArray(), 0.014);
  mesh.quaternion.setFromUnitVectors(vertical, along.normalize());
  return mesh;
}

export function buildLamp(recipe: LampRecipe) {
  const root = new Group();
  root.name = recipe.style === "hall" ? "Grand Hall streetlamp" : "Neon District streetlamp";
  root.userData.lampRecipe = { ...recipe };
  const accent = new Color(LAMP_COLORS[recipe.color]);
  const finish = FINISH[recipe.style];
  const metal = new MeshStandardMaterial({ name: "Powder coated metal", color: finish.frame, metalness: 0.47, roughness: 0.51 });
  const trim = new MeshStandardMaterial({ name: "Metal fittings", color: finish.trim, metalness: 0.62, roughness: 0.34 });
  const dark = new MeshStandardMaterial({ name: "Recessed metal", color: finish.dark, metalness: 0.38, roughness: 0.63 });
  const paver = new MeshStandardMaterial({ name: "Ground flange", color: finish.sole, metalness: 0.19, roughness: 0.68 });
  const glass = new MeshStandardMaterial({
    name: "Diffuser",
    color: accent.clone().lerp(new Color("#313842"), recipe.lit ? 0.08 : 0.72),
    roughness: 0.36,
    metalness: 0.04,
    emissive: accent,
    emissiveIntensity: recipe.lit ? (recipe.style === "hall" ? 1.05 : 1.55) : 0,
  });
  const { height, reach } = recipe;
  const post = new Group();
  post.name = "Post with ground flange";
  root.add(post);

  if (recipe.style === "hall") {
    const baseProfile = [[0.001, 0], [0.258, 0], [0.258, 0.048], [0.231, 0.065], [0.205, 0.128], [0.164, 0.15],
      [0.159, 0.29], [0.132, 0.33], [0.106, 0.41], [0.001, 0.41]];
    attach(post, "Cast base", new LatheGeometry(baseProfile.map(([r, y]) => new Vector2(r, y)), 36), metal, 0, 0);
    column(post, "Mounting plate", paver, 0.268, 0.275, 0.01, 0.044, 0, 12);
    column(post, "Tapered post", metal, 0.048, 0.101, 0.32, height - 0.16);
    for (const [y, radius, size] of [[0.141, 0.169, 0.010], [0.317, 0.132, 0.010], [0.474, 0.098, 0.007],
      [height - 0.62, 0.069, 0.009], [height - 0.29, 0.066, 0.008]]) {
      attach(post, "Turned collar", ringGeometry(radius, size), trim, 0, y);
    }
    column(post, "Crown collar", metal, 0.07, 0.052, height - 0.21, height - 0.091);
    attach(post, "Bronze finial", new SphereGeometry(0.046, 20, 12), trim, 0, height - 0.046);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const x = Math.cos(a) * 0.163;
      const z = Math.sin(a) * 0.163;
      attach(post, "Cast base rib", new CylinderGeometry(0.012, 0.022, 0.12, 8), dark, x, 0.201, z);
    }
  } else {
    box(post, "Ground plate", paver, [0.56, 0.07, 0.48], [0, 0.035, 0], 0.024);
    box(post, "Service plinth", dark, [0.32, 0.32, 0.30], [0, 0.202, 0], 0.041);
    box(post, "Extruded post", metal, [0.145, height - 0.27, 0.155], [0, (height + 0.27) / 2, 0], 0.024);
    box(post, "Top housing", dark, [0.185, 0.205, 0.19], [0, height - 0.13, 0], 0.025);
    box(post, "Service panel", metal, [0.13, 0.185, 0.018], [0, 0.211, 0.154], 0.012);
    box(post, "Reflector stripe", trim, [0.036, 0.48, 0.012], [0, 0.76, 0.081], 0.005);
    box(post, "Locator strip", glass, [0.023, 0.18, 0.011], [0, height - 0.71, 0.082], 0.005);
    for (const x of [-0.208, 0.208]) for (const z of [-0.176, 0.176]) {
      attach(post, "Ground bolt", new CylinderGeometry(0.021, 0.021, 0.027, 6), trim, x, 0.08, z);
    }
  }

  for (let i = 0; i < recipe.arms; i++) {
    const side = i ? -1 : 1;
    const x = side * reach;
    const headTop = height - 0.18;
    const arm = new Group();
    arm.name = `Arm ${i + 1}`;
    root.add(arm);
    const jointY = height - (recipe.shade === "blade" ? 0.38 : 0.22);
    if (recipe.style === "hall") {
      curve(arm, "Swept cast arm", metal, 0.029, [
        [side * 0.034, height - 0.54, 0], [side * reach * 0.36, height - 0.42, 0],
        [side * reach * 0.63, jointY + 0.045, 0], [side * reach * 0.85, jointY + 0.076, 0], [x, jointY, 0],
      ]);
      curve(arm, "Curled stay", trim, 0.015, [
        [side * 0.058, height - 0.65, 0], [side * reach * 0.33, height - 0.63, 0],
        [side * reach * 0.50, height - 0.49, 0], [side * reach * 0.44, height - 0.44, 0], [side * reach * 0.35, height - 0.49, 0],
      ]);
    } else {
      beam(arm, "Angled link", metal, [side * 0.038, height - 0.52, 0], [side * reach * 0.52, jointY, 0], 0.085, 0.12);
      beam(arm, "Upper rail", dark, [side * reach * 0.51, jointY, 0], [x, jointY, 0], 0.079, 0.115);
      const fastener = attach(arm, "Arm fastener", new CylinderGeometry(0.026, 0.026, 0.02, 8), trim, side * reach * 0.52, jointY, 0.062);
      fastener.rotateX(Math.PI / 2);
    }

    const shade = new Group();
    shade.name = `Shade ${i + 1}`;
    arm.add(shade);
    if (recipe.shade === "lantern") {
      const foot = headTop - 0.53;
      const top = headTop - 0.13;
      column(shade, "Octagonal lantern base", dark, 0.114, 0.082, foot, foot + 0.078, x, 8);
      column(shade, "Base band", trim, 0.123, 0.123, foot + 0.062, foot + 0.092, x, 8);
      column(shade, "Frosted lantern glass", glass, 0.149, 0.092, foot + 0.087, top, x, 4).rotateY(turn);
      column(shade, "Copper roof lip", trim, 0.185, 0.181, top - 0.022, top + 0.013, x, 8);
      column(shade, "Beveled lantern roof", metal, 0.072, 0.191, top, headTop + 0.024, x, 8);
      column(shade, "Shade suspension", trim, 0.034, 0.047, jointY - 0.028, headTop + 0.038, x);
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const dx = Math.cos(a), dz = Math.sin(a);
        beam(shade, "Cage rib", dark, [x + dx * 0.095, foot + 0.073, dz * 0.095], [x + dx * 0.15, top, dz * 0.15], 0.017, 0.017);
      }
    } else {
      const bodyX = x + side * 0.06;
      const y = jointY + 0.005;
      box(shade, "Blade upper housing", metal, [0.51, 0.12, 0.32], [bodyX, y, 0], 0.042);
      box(shade, "Recessed driver tray", dark, [0.39, 0.052, 0.25], [bodyX, y - 0.064, 0], 0.023);
      box(shade, "Linear diffuser", glass, [0.365, 0.042, 0.20], [bodyX, y - 0.095, 0], 0.017);
      for (const z of [-0.149, 0.149]) box(shade, "Edge light", glass, [0.31, 0.027, 0.022], [bodyX, y - 0.019, z], 0.01);
      for (const dx of [-0.21, 0.21]) box(shade, "Housing end trim", trim, [0.029, 0.07, 0.26], [bodyX + dx, y + 0.003, 0], 0.012);
    }
  }
  return root;
}

export function disposeLamp(model: Group) {
  const materials = new Set<Material>(), geometries = new Set<BufferGeometry>();
  model.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
