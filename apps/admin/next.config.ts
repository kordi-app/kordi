import { fileURLToPath } from "node:url";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { prepareStudioPublic, studioBuild } from "../../scripts/studio-catalog.mjs";
import type { NextConfig } from "next";

const root = fileURLToPath(new URL("../../", import.meta.url));

const config = {
  env: { NEXT_PUBLIC_STUDIO_BUILD: studioBuild },
  turbopack: { root },
  outputFileTracingRoot: root,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ] }];
  },
} satisfies NextConfig;

export default function adminConfig(phase: string) {
  if (phase === PHASE_DEVELOPMENT_SERVER || phase === PHASE_PRODUCTION_BUILD) {
    prepareStudioPublic(fileURLToPath(new URL("./public/", import.meta.url)));
  }
  return config;
}
