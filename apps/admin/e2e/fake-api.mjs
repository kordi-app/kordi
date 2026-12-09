import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

const sessions = new Set();
const player = { id: "17", nickname: "물결연주자", role: "USER", createdAt: "2026-12-07T00:00:00Z" };
const snapshot = {
  player, coins: "82", bait: 3,
  fish: [{ id: "seahorse", held: 2, caught: 4, donated: true, model: false }],
  wardrobe: ["tide-sailor"], equippedFashion: { garment: "tide-sailor" }, unlocked: ["moon-whale"],
  appearance: { body: "cream", hat: null, face: "default", accessory: null, pet: "moon-whale" },
};

function reply(res, status, data = null) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ data }));
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/health") return reply(res, 200);
  if (url.pathname === "/api/admin/auth/login" && req.method === "POST") {
    let body = "";
    for await (const part of req) body += part;
    const { email, password } = JSON.parse(body);
    if (email !== "root@example.test" || password !== "fixture password only") return reply(res, 401);
    const token = randomBytes(32).toString("base64url");
    sessions.add(token);
    return reply(res, 200, { token, expiresIn: 1800 });
  }
  const token = req.headers.authorization?.slice("Bearer ".length);
  if (!sessions.has(token)) return reply(res, 401);
  if (url.pathname === "/api/admin/auth/logout" && req.method === "POST") {
    sessions.delete(token);
    return reply(res, 200);
  }
  if (url.pathname === "/api/admin/session") return reply(res, 200, { id: "3", nickname: "운영계정" });
  if (url.pathname === "/api/admin/players") {
    if (url.searchParams.get("name") === "#99") {
      sessions.delete(token);
      return reply(res, 403);
    }
    return reply(res, 200, { players: [player], hasMore: false });
  }
  if (url.pathname === "/api/admin/players/17") return reply(res, 200, snapshot);
  return reply(res, 404);
}).listen(3512, "127.0.0.1");
