// Preserve the game's existing wear anchors when opening the catalogue in Blender.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Uint8BufferAttribute,
} from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { createServer } from "vite";

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const destination = process.argv[2] ?? "/tmp/kordi-wardrobe-bases";
const source = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: false,
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  appType: "custom",
  esbuild: { jsx: "automatic" },
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const prefix = "/src/entities/character";
const ui = (name) => source.ssrLoadModule(`${prefix}/ui/${name}`);
const exporter = new GLTFExporter();

/** The traditional hat/accessory components are static JSX. Bake their established local placements. */
function addParts(element, root, id, counter = { n: 0 }) {
  if (!element) return;
  if (Array.isArray(element)) {
    element.forEach((child) => addParts(child, root, id, counter));
    return;
  }
  const { type, props } = element;
  if (typeof type === "symbol") return addParts(props.children, root, id, counter);
  if (typeof type === "function") return addParts(type(props), root, id, counter);
  const object = type === "group" ? new Group() : new Mesh(props.geometry, props.material);
  if (type === "mesh") {
    if (!props.geometry || !props.material) throw new Error(`Missing mesh source for ${id}`);
    object.name = `${id}_Base${counter.n++}`;
  } else if (type !== "group") {
    throw new Error(`Cannot bake ${type} for ${id}`);
  }
  if (props.position) object.position.fromArray(props.position);
  if (props.rotation) object.rotation.fromArray(props.rotation);
  if (typeof props.scale === "number") object.scale.setScalar(props.scale);
  else if (props.scale) object.scale.fromArray(props.scale);
  root.add(object);
  if (type === "group") addParts(props.children, object, id, counter);
}

function add(root, id, label, geometry, material) {
  if (!geometry) return;
  const mesh = new Mesh(geometry, material);
  mesh.name = `${id}_${label}`;
  root.add(mesh);
}

async function dump(id, root) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const color = object.geometry.getAttribute("color");
    if (!color || color.normalized) return;
    // Pack vertex paint for shipping without quantizing the geometry or wear pivots.
    const geometry = object.geometry.clone();
    const rgba = new Uint8BufferAttribute(new Uint8Array(color.count * 4), 4, true);
    for (let i = 0; i < color.count; i++) rgba.setXYZW(i, color.getX(i), color.getY(i), color.getZ(i), 1);
    geometry.setAttribute("color", rgba);
    object.geometry = geometry;
  });
  const result = await exporter.parseAsync(root, { binary: true });
  await writeFile(join(destination, id + ".glb"), new Uint8Array(result));
}

await mkdir(destination, { recursive: true });
try {
  const [{ makeArm, makeBody, makeFoot }, { BaseHat, BaseAccessory, Eyes }, { makeTailorGarment }, { makeSleeveGeometry },
    { headDesigns }, { trinketDesigns }, { finishes, TailorSculpt }, { HAT_IDS, ACCESSORY_IDS }, { TAILOR_STOCK }] = await Promise.all([
    ui("kordi-geometry.ts"), ui("character-parts.tsx"), ui("tailor-garment-patterns.ts"), ui("tailor-garments.tsx"),
    ui("tailor-head-designs.ts"), ui("tailor-trinket-designs.ts"), ui("tailor-sculpt.ts"),
    source.ssrLoadModule(`${prefix}/model/catalog.ts`), source.ssrLoadModule(`${prefix}/model/tailor.ts`),
  ]);
  const avatar = new Group();
  const cream = new MeshStandardMaterial({ color: "#f4efe6", vertexColors: true, roughness: 0.54 });
  add(avatar, "kordi", "Body", makeBody(), cream);
  add(avatar, "kordi", "Mitten", makeArm(), cream);
  add(avatar, "kordi", "Boot", makeFoot(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }));
  await dump("kordi", avatar);
  const face = new Group();
  addParts(Eyes({ face: "default" }), face, "review-eyes");
  await dump("review-eyes", face);

  for (const id of TAILOR_STOCK.garment) {
    const root = new Group();
    const { cloth, metal, light } = makeTailorGarment(id);
    const fabric = finishes.cloth.clone();
    fabric.roughness = id === "rain-slicker" ? 0.47 : id === "lantern-kimono" ? 0.52 : 0.82;
    add(root, id, "Cloth", cloth, fabric);
    add(root, id, "Hardware", metal, finishes.metal);
    add(root, id, "Light", light, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
    add(root, id, "Sleeve", makeSleeveGeometry(id), fabric);
    await dump(id, root);
  }
  for (const [id, model] of Object.entries({ ...headDesigns, ...trinketDesigns })) {
    const root = new Group();
    const sculpt = new TailorSculpt();
    model(sculpt);
    for (const { geometry, finish } of sculpt.finish()) add(root, id, finish, geometry, finishes[finish]);
    await dump(id, root);
  }
  for (const [ids, build] of [[HAT_IDS.filter((id) => !id.includes("crown")), (hat) => BaseHat({ hat })], [ACCESSORY_IDS, (accessory) => BaseAccessory({ accessory })]]) {
    for (const id of ids) {
      const root = new Group();
      addParts(build(id), root, id);
      await dump(id, root);
    }
  }
} finally {
  await source.close();
}
