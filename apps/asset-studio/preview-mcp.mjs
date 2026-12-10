import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { PREVIEW_URL, previewStore } from "./preview-store.mjs";

await previewStore.setup();

const result = (value) => ({ content: [{ type: "text", text: JSON.stringify(value) }], structuredContent: value });

function createServer() {
  const server = new McpServer({ name: "kordi-studio-preview", version: "1.0.0" });
  server.registerTool("preview_workspace", {
    description: "Find the Kordi 3D Studio local preview inbox and browser URL. Export your generated GLB into this inbox before calling preview_glb.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, () => result({ inbox: previewStore.inbox, viewer: PREVIEW_URL }));

  server.registerTool("preview_glb", {
    description: `Show a locally generated GLB in the open Kordi Studio session preview. Use a filename in ${previewStore.inbox}. This changes only the preview, not game assets.`,
    inputSchema: z.object({ file: z.string().max(100), label: z.string().max(100).optional() }),
    annotations: { destructiveHint: false, openWorldHint: false },
  }, async ({ file, label }) => {
    try {
      const metadata = await previewStore.publish(file, label);
      return result({ ...metadata, viewer: PREVIEW_URL });
    } catch (error) {
      const message = error?.code === "ENOENT" ? "Put the GLB in the preview inbox first." : error?.message ?? "Could not publish the preview.";
      return { isError: true, content: [{ type: "text", text: message }] };
    }
  });
  return server;
}

serveStdio(createServer, { onerror: (error) => console.error("Kordi preview MCP:", error.message) });
