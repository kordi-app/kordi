import { z } from "zod";
import { REGION_IDS } from "../../engine/regions";
import type { AssetDraws, AssetReport } from "../frame/asset-capture";
import type { Catalog } from "./library-render";

const count = z.int().nonnegative();
const draws = z.object({ calls: count, triangles: count });
const schema = draws.extend({
  kind: z.literal("kordi-assets"), version: z.literal(1),
  region: z.enum(REGION_IDS), quality: z.enum(["high", "low", "minimal"]),
  frames: z.int().positive(), elapsedMs: z.number().positive(), cpuMs: z.number().nonnegative(),
  recentGpuMs: z.number().nonnegative().nullable(), players: count, dpr: z.number().positive(),
  assets: z.array(z.object({
    path: z.string().max(256).endsWith(".glb"), screen: draws, shadow: draws, secondary: draws,
    peakInstances: count, high: count, low: count,
  })).max(2048),
}) satisfies z.ZodType<AssetReport>;

export type Measurement = AssetDraws & { triangles: number; calls: number };
export type Profile = {
  report: AssetReport;
  revision: string;
  models: Map<string, Measurement>;
  triangles: number;
  calls: number;
};

export async function readProfile(file: File, catalog: Catalog): Promise<Profile> {
  if (file.size > 1024 * 1024) throw new Error("Recording too large");
  const report = schema.parse(JSON.parse(await file.text()));
  const paths = new Set(catalog.entries.map(entry => entry.path));
  const models = new Map<string, Measurement>();
  const seen = new Set<string>();
  let triangles = 0, calls = 0;
  for (const row of report.assets) {
    if (seen.has(row.path)) throw new Error("Duplicate asset");
    seen.add(row.path);
    const tris = row.screen.triangles + row.shadow.triangles + row.secondary.triangles;
    const draws = row.screen.calls + row.shadow.calls + row.secondary.calls;
    if (!draws) throw new Error("Empty asset");
    triangles += tris;
    calls += draws;
    if (paths.has(row.path)) models.set(row.path, { ...row, triangles: tris, calls: draws });
  }
  if (calls > report.calls || triangles > report.triangles) throw new Error("Inconsistent scene totals");
  const matched = [...models.values()];
  return {
    report, revision: catalog.revision, models,
    triangles: matched.reduce((sum, row) => sum + row.triangles, 0),
    calls: matched.reduce((sum, row) => sum + row.calls, 0),
  };
}
