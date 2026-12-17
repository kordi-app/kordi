import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { studioCatalog } from "../../scripts/studio-catalog.mjs";
import { propAiPlugin } from "./prop-ai-server";
import { studioPreviewPlugin } from "./preview-server.mjs";

export default defineConfig({
  base: "./",
  publicDir: fileURLToPath(new URL("../../public", import.meta.url)),
  plugins: [propAiPlugin(), studioPreviewPlugin(), {
    name: "studio-catalog",
    configureServer(server) {
      const world = fileURLToPath(new URL("../../public/world/", import.meta.url));
      const messages = fileURLToPath(new URL("../../src/shared/config/messages/", import.meta.url));
      let catalog: string | undefined;
      server.watcher.add([world, messages]);
      server.watcher.on("all", (_, path) => {
        if (path.startsWith(world) || path.startsWith(messages)) catalog = undefined;
      });
      server.middlewares.use("/studio-catalog.json", (_request, response) => {
        response.setHeader("Content-Type", "application/json");
        response.setHeader("Cache-Control", "no-store");
        catalog ??= JSON.stringify(studioCatalog());
        response.end(catalog);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "studio-catalog.json", source: JSON.stringify(studioCatalog()) });
    },
  }],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../../src", import.meta.url)),
      "/fonts": fileURLToPath(new URL("../../public/fonts", import.meta.url)),
    },
    dedupe: ["react", "react-dom", "next-intl"],
  },
  // Lazy region previews must not trigger a full page reload on their first selection in dev.
  optimizeDeps: { include: [
    "three/examples/jsm/controls/OrbitControls.js",
    "three/examples/jsm/controls/TransformControls.js",
    "three/examples/jsm/exporters/GLTFExporter.js",
    "three/examples/jsm/environments/RoomEnvironment.js",
    "three/examples/jsm/geometries/ParametricGeometry.js",
    "three/examples/jsm/geometries/RoundedBoxGeometry.js",
    "three/examples/jsm/math/ImprovedNoise.js",
    "three/examples/jsm/loaders/GLTFLoader.js",
    "three/examples/jsm/libs/fflate.module.js",
    "three/examples/jsm/utils/BufferGeometryUtils.js",
    "three/examples/jsm/utils/SkeletonUtils.js",
  ] },
  server: {
    host: "127.0.0.1",
    port: 6010,
    strictPort: true,
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.studio-preview/**"] },
    watch: { ignored: ["**/.studio-preview/**"] },
  },
  build: { outDir: "build" },
});
