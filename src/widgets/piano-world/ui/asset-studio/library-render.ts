import { PMREMGenerator, WebGLRenderer, type Light as SceneLight } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Zip, ZipPassThrough } from "three/examples/jsm/libs/fflate.module.js";
import { loadStudioGlb } from "./studio-render";
import { releaseModel, reviewScene } from "./model-review";
import type { Light } from "./studio-lighting";

export type LibraryModel = {
  id: string; path: string; category: "fish" | "wardrobe" | "world"; ko: string; en: string;
  bytes: number; triangles: number; revision: string; poster?: string;
};
export type Catalog = { build: string; revision: string; entries: LibraryModel[]; regions: Record<"ko" | "en", Record<string, string>> };
export const resource = (path: string) => "./world/" + path.split("/").map(encodeURIComponent).join("/");
export const modelUrl = (model: LibraryModel) => resource(model.path) + "?v=" + model.revision;
export const REVIEW_TRIANGLES = 25_000;
export const REVIEW_BYTES = 1024 * 1024;
export const needsReview = (model: LibraryModel) => model.triangles >= REVIEW_TRIANGLES || model.bytes >= REVIEW_BYTES;

// One context and light probe per queue. Never allocate a WebGL canvas per card.
export function createStudioRenderer(width: number) {
  const gl = new WebGLRenderer({ antialias: true, alpha: true });
  gl.setSize(width, width * 0.75, false);
  const generator = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const map = generator.fromScene(room, 0.04);
  generator.dispose();
  room.dispose();
  const loader = new GLTFLoader();
  return {
    async render(model: LibraryModel, signal: AbortSignal, light: Light, transparent: boolean) {
      const bytes = await loadStudioGlb(modelUrl(model), signal, model.revision);
      const { scene } = await loader.parseAsync(bytes, "");
      try {
        signal.throwIfAborted();
        scene.traverse(node => { if ((node as SceneLight).isLight) node.visible = false; });
        const draw = reviewScene(scene, 4 / 3, map.texture);
        draw(gl, light, model.category === "fish" ? 10 : 24, model.category === "fish" ? 6 : 12, transparent);
        return await new Promise<Blob>((resolve, reject) => gl.domElement.toBlob(
          blob => blob ? resolve(blob) : reject(new Error("PNG export failed")), "image/png"));
      } finally { releaseModel(scene); }
    },
    dispose() {
      map.dispose();
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}

export type RenderResult = { model: LibraryModel; png: Blob };

export async function studioArchive(results: RenderResult[]) {
  // PNGs are already compressed. Append one at a time to avoid decoding the entire library into memory.
  const chunks: Blob[] = [];
  const zip = new Zip((error, bytes) => {
    if (error) throw error;
    chunks.push(new Blob([new Uint8Array(bytes)]));
  });
  for (const [index, { model, png }] of results.entries()) {
    const safeName = model.id.replace(/[^a-z0-9_-]/gi, "_");
    const file = new ZipPassThrough(String(index + 1).padStart(3, "0") + "-" + safeName + ".png");
    zip.add(file);
    file.push(new Uint8Array(await png.arrayBuffer()), true);
  }
  zip.end();
  return new Blob(chunks, { type: "application/zip" });
}
