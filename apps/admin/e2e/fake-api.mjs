import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const sessions = new Map();
let studio = null;
const names = ["고요한밤", "오후의건반", "새벽연습", "바닷가왈츠", "별빛연주자", "숲속피아노", "잔잔한선율", "도레미산책", "파도와건반", "건반고래", "음표수집가", "구름산책", "호수의노래", "오선지", "코드러버", "겨울노트", "물결연주자", "네온우체부", "피아노숲", "달빛산책", "은빛고래", "찬란한화음"];
const players = names.map((nickname, index) => ({
  id: String(index + 1), nickname, role: index === 20 ? "ADMIN" : "USER",
  createdAt: new Date(Date.UTC(2026, 11, 7 - Math.floor((21 - index) / 4), 0, index)).toISOString(),
}));
const player = players[16];
const operator = { id: "3", nickname: "운영계정" };
const visitId = "baddcafe-0000-4000-8000-000000000001";
const enteredAt = "2026-12-06T06:15:00Z";
const overview = { recentGuestVisits: [{ visitId, enteredAt }], totalPlayers: players.length, joinedToday: 4, joinedLastSevenDays: 22, guestWorldVisits: { today: 0, lastSevenDays: 14, total: 37 }, asOf: "2026-12-07T06:15:00Z" };

function playerPage(name, order, cursor) {
  const oldest = order === "OLDEST";
  const filtered = players.filter(({ id, nickname }) =>
    (!name || nickname.startsWith(name) || `#${id}` === name) &&
    (!cursor || (oldest ? Number(id) > Number(cursor) : Number(id) < Number(cursor))),
  );
  if (!oldest) filtered.reverse();
  return { players: filtered.slice(0, 20), hasMore: filtered.length > 20 };
}
const snapshot = {
  player, coins: "82", bait: 3,
  fish: [{ id: "seahorse", held: 2, caught: 4, donated: true, model: false }],
  wardrobe: ["tide-sailor"], equippedFashion: { garment: "tide-sailor" }, unlocked: ["moon-whale"],
  appearance: { body: "sky", hat: "headphones", face: "smile", accessory: "scarf", pet: "moon-whale" },
  records: {
    quiz: [{ difficulty: "EASY", score: 820, correct: 8, questions: 10, achievedAt: "2026-12-07T00:00:00Z" }],
    courses: [{ course: "NIGHT", timeMs: 27462, achievedAt: "2026-12-07T00:00:00Z" }],
    adventure: { score: 1500, defeated: 4, durationMs: 55000, achievedAt: "2026-12-07T00:00:00Z" },
    accompaniment: [{ lesson: "pop", mode: "play", bestMatched: 4, bestOnTime: 3, lastPracticedAt: "2026-12-07T00:00:00Z" }],
    reading: [{ stage: "before", startedAt: "2026-12-07T00:00:00Z", completed: true, onTime: 1, measures: 3 }],
    recentQuiz: [{ difficulty: "EASY", score: 650, correct: 6, questions: 10, attemptedAt: "2026-12-07T00:00:00Z" }],
    review: { tracked: 8, due: 3, lastSeenAt: "2026-12-07T00:00:00Z" },
    awakeWarpStones: ["drums", "plaza"],
  },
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
    if (!["root@example.test", "studio@example.test"].includes(email) || password !== "fixture password only") return reply(res, 401);
    const token = randomBytes(32).toString("base64url");
    const scope = email === "root@example.test" ? "root" : "studio";
    sessions.set(token, scope);
    return reply(res, 200, { token, expiresIn: 604800, scope });
  }
  const token = req.headers.authorization?.slice("Bearer ".length);
  const scope = sessions.get(token);
  if (!scope) return reply(res, 401);
  if (url.pathname === "/api/admin/auth/logout" && req.method === "POST") {
    sessions.delete(token);
    return reply(res, 200);
  }
  const studioPath = "/api/admin/studio/preview";
  if (url.pathname === studioPath && req.method === "POST") {
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const bytes = Buffer.concat(chunks);
    if (bytes.subarray(0, 4).toString("ascii") !== "glTF") return reply(res, 400);
    const snapshot = {
      revision: randomUUID(), file: url.searchParams.get("file"),
      bytes: bytes.length, publishedAt: new Date().toISOString(),
    };
    studio = { bytes, snapshot };
    return reply(res, 200, snapshot);
  }
  if (url.pathname === studioPath) return reply(res, 200, { snapshot: studio?.snapshot ?? null, root: scope === "root" });
  if (url.pathname.startsWith(`${studioPath}/`)) {
    if (!studio || url.pathname !== `${studioPath}/${studio.snapshot.revision}`) return reply(res, 404);
    return res.writeHead(200, { "content-type": "model/gltf-binary" }).end(studio.bytes);
  }
  if (scope !== "root") return reply(res, 403);
  if (url.pathname === `/api/admin/guest-visits/${visitId}`) return reply(res, 200, { hasMore: false, events:
    [["region",""],["wake","tower"],["warp","plaza"],["cast","front"],["catch","minnow"]].map(([kind, detail], i) =>
      ({ id: String(i + 1), region: "hall", at: enteredAt, kind, detail })) });
  if (url.pathname === "/api/admin/session") return reply(res, 200, operator);
  if (url.pathname === "/api/admin/dashboard") return reply(res, 200, { operator, overview, players: playerPage() });
  if (url.pathname === "/api/admin/players") {
    const name = url.searchParams.get("name");
    if (name === "#99") {
      sessions.delete(token);
      return reply(res, 403);
    }
    return reply(res, 200, playerPage(name, url.searchParams.get("order"), url.searchParams.get("cursor")));
  }
  if (url.pathname === "/api/admin/players/17") return reply(res, 200, snapshot);
  return reply(res, 404);
}).listen(3512, "127.0.0.1");
