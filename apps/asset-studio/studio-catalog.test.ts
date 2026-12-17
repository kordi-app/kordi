import { expect, it } from "vitest";
import { copyFileSync, mkdtempSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studioCatalog } from "../../scripts/studio-catalog.mjs";

it("indexes public models and their Korean labels, triangle counts and previews", () => {
  const { entries } = studioCatalog();
  expect(entries.find(entry => entry.path === "fish/models/koi.glb")).toMatchObject({
    category: "fish", ko: "비단잉어", poster: "fish/koi.webp",
  });
  expect(entries.find(entry => entry.id === "beret")?.category).toBe("wardrobe");
  expect(entries.find(entry => entry.id === "piano-tabby")?.category).toBe("world");
  expect(new Set(entries.map(entry => entry.path)).size).toBe(entries.length);
  for (const entry of entries) {
    expect(entry.triangles).toBeGreaterThan(0);
    expect(entry.geometryBytes).toBeGreaterThan(0);
    expect(entry.geometryBytes).toBeLessThanOrEqual(entry.bytes);
    expect(entry.revision).toMatch(/^[a-f0-9]{16}$/);
  }
});

it("tracks creation, same-name replacements and removal without following symlinks", () => {
  const folder = mkdtempSync(join(tmpdir(), "studio-world-"));
  try {
    const file = join(folder, "New piece.GLB");
    const original = studioCatalog(folder);
    copyFileSync("public/world/fish/models/koi.glb", file);
    symlinkSync(file, join(folder, "ignored.glb"));
    const first = studioCatalog(folder);
    expect(first.entries).toHaveLength(1);
    expect(first.revision).not.toEqual(original.revision);
    copyFileSync("public/world/models/workshop-toolbox.glb", file);
    const second = studioCatalog(folder);
    expect(second.build).toBe(first.build);
    expect(second.revision).not.toEqual(first.revision);
    expect(second.entries[0].revision).not.toEqual(first.entries[0].revision);
    unlinkSync(file);
    expect(studioCatalog(folder).revision).toEqual(original.revision);
  } finally { rmSync(folder, { recursive: true }); }
});
