// Run from the client directory: node scripts/export-fish-models.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Mesh, MeshStandardMaterial, Uint8BufferAttribute } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { createServer } from "vite";

// GLTFExporter uses this browser API to pack its final binary Blob.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const destination = new URL("../public/world/fish/models/", import.meta.url);
const source = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: false,
  appType: "custom",
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.06 });
const exporter = new GLTFExporter();
try {
  const { SPECIES } = await source.ssrLoadModule("/src/widgets/piano-world/lib/fishing-catalog.ts");
  const { buildFishModel } = await source.ssrLoadModule("/src/widgets/piano-world/ui/neon-fishing/models/specimen.ts");
  await mkdir(destination, { recursive: true });
  for (const fish of SPECIES) {
    const geometry = buildFishModel(fish);
    geometry.deleteAttribute("uv");
    const colors = geometry.getAttribute("color");
    const rgba = new Uint8BufferAttribute(new Uint8Array(colors.count * 4), 4, true);
    for (let i = 0; i < colors.count; i++) rgba.setXYZW(i, colors.getX(i), colors.getY(i), colors.getZ(i), 1);
    geometry.setAttribute("color", rgba);
    const model = new Mesh(geometry, material);
    model.name = fish;
    const binary = await exporter.parseAsync(model, { binary: true });
    await writeFile(new URL(fish + ".glb", destination), new Uint8Array(binary));
    geometry.dispose();
  }
} finally {
  material.dispose();
  await source.close();
}
