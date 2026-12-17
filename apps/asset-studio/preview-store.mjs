import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectGlb, MAX_GLB_BYTES } from "../../src/widgets/piano-world/ui/asset-studio/glb-validation.mjs";

export const PREVIEW_URL = "http://127.0.0.1:6010/?preview=session";
export { inspectGlb, MAX_GLB_BYTES };
const MAX_METADATA_BYTES = 2048;
const FILENAME = /^[a-z0-9][a-z0-9_.-]{0,95}\.glb$/i;

export function createPreviewStore(directory) {
  const inbox = join(directory, "inbox");
  const current = join(directory, "current.preview");
  return {
    inbox,

    async setup() {
      await mkdir(inbox, { recursive: true });
    },

    async publish(file, label) {
      if (!FILENAME.test(file)) throw new Error("Use a .glb filename directly inside the preview inbox.");
      const input = await open(join(inbox, file), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      let bytes;
      try {
        const stat = await input.stat();
        if (!stat.isFile() || stat.size > MAX_GLB_BYTES) throw new Error("Expected a regular GLB file up to 24 MB.");
        bytes = await input.readFile();
      } finally {
        await input.close();
      }
      inspectGlb(bytes);

      const metadata = {
        revision: randomUUID(), file, label: label?.trim() || file,
        bytes: bytes.length, publishedAt: new Date().toISOString(),
      };
      const header = Buffer.from(JSON.stringify(metadata));
      if (header.length > MAX_METADATA_BYTES) throw new Error("The preview label is too long.");
      const prefix = Buffer.alloc(4);
      prefix.writeUInt32LE(header.length);
      const temporary = join(directory, `${metadata.revision}.tmp`);
      try {
        await writeFile(temporary, Buffer.concat([prefix, header, bytes]), { flag: "wx", mode: 0o600 });
        // One rename swaps the metadata and GLB together. A reader never sees a half-published model.
        await rename(temporary, current);
      } finally {
        await unlink(temporary).catch(() => {});
      }
      return metadata;
    },

    async openLatest() {
      const handle = await open(current, constants.O_RDONLY | constants.O_NOFOLLOW).catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (!handle) return null;

      try {
        const prefix = Buffer.alloc(4);
        if ((await handle.read(prefix, 0, prefix.length, 0)).bytesRead !== prefix.length) throw new Error("Invalid preview snapshot.");
        const size = prefix.readUInt32LE();
        if (size === 0 || size > MAX_METADATA_BYTES) throw new Error("Invalid preview snapshot.");
        const header = Buffer.alloc(size);
        if ((await handle.read(header, 0, size, 4)).bytesRead !== size) throw new Error("Invalid preview snapshot.");
        const metadata = JSON.parse(header.toString("utf8"));
        const offset = size + 4;
        if (!Number.isInteger(metadata.bytes) || metadata.bytes < 20 || metadata.bytes > MAX_GLB_BYTES ||
          (await handle.stat()).size !== offset + metadata.bytes) throw new Error("Invalid preview snapshot.");
        return { handle, offset, metadata };
      } catch (error) {
        await handle.close();
        throw error;
      }
    },
  };
}

export const previewStore = createPreviewStore(process.env.KORDI_STUDIO_PREVIEW_DIR || fileURLToPath(new URL("./.studio-preview/", import.meta.url)));
