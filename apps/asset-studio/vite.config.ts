import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { propAiPlugin } from "./prop-ai-server";
import { studioPreviewPlugin } from "./preview-server.mjs";

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [propAiPlugin(), studioPreviewPlugin()],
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
