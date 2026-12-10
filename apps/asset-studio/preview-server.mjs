import { pipeline } from "node:stream/promises";
import { previewStore } from "./preview-store.mjs";

const PREFIX = "/__studio/preview/";
const LOCAL = /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/;

/** @returns {import('vite').Plugin} */
export function studioPreviewPlugin() {
  return {
    name: "kordi-session-preview",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith(PREFIX)) return next();
        const { host = "", origin } = req.headers;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        if (!LOCAL.test(host) || req.headers["sec-fetch-site"] === "cross-site" || (origin && origin !== `http://${host}`)) {
          res.statusCode = 403;
          return res.end();
        }
        if (req.method !== "GET") {
          res.setHeader("Allow", "GET");
          res.statusCode = 405;
          return res.end();
        }

        const url = new URL(req.url, "http://localhost");
        if (url.pathname !== `${PREFIX}latest` && url.pathname !== `${PREFIX}model.glb`) {
          res.statusCode = 404;
          return res.end();
        }

        try {
          const snapshot = await previewStore.openLatest();
          try {
            if (url.pathname === `${PREFIX}latest`) {
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              return res.end(JSON.stringify(snapshot?.metadata ?? null));
            }
            if (!snapshot || url.searchParams.get("revision") !== snapshot.metadata.revision) {
              res.statusCode = 404;
              return res.end();
            }
            res.setHeader("Content-Type", "model/gltf-binary");
            res.setHeader("Content-Length", snapshot.metadata.bytes);
            await pipeline(snapshot.handle.createReadStream({ start: snapshot.offset, autoClose: false }), res);
          } finally {
            await snapshot?.handle.close();
          }
        } catch {
          if (!res.headersSent && !res.destroyed) res.statusCode = 500;
          if (!res.destroyed) res.end();
        }
      });
    },
  };
}
