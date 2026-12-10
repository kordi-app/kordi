import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const [, , file, label] = process.argv;
const server = spawn(process.execPath, [fileURLToPath(new URL("../preview-mcp.mjs", import.meta.url))], {
  stdio: ["pipe", "pipe", "inherit"],
});
const lines = createInterface({ input: server.stdout });
const pending = new Map();
let next = 0;

lines.on("line", (line) => {
  const message = JSON.parse(line);
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  if (message.error) waiter.reject(new Error(message.error.message));
  else waiter.resolve(message.result);
});
server.on("exit", () => {
  for (const waiter of pending.values()) waiter.reject(new Error("Studio preview MCP exited."));
});

function send(method, params, id) {
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params, id })}\n`);
}

function request(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    send(method, params, id);
  });
}

try {
  await request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "studio-test", version: "1" } });
  send("notifications/initialized", {});
  const { tools } = await request("tools/list", {});
  if (!tools.some((tool) => tool.name === "preview_glb")) throw new Error("Missing preview_glb MCP tool.");
  const published = await request("tools/call", { name: "preview_glb", arguments: { file, label } });
  if (published.isError) throw new Error(published.content[0].text);
  console.log(JSON.stringify(published.structuredContent));
} finally {
  server.stdin.end();
  lines.close();
}
