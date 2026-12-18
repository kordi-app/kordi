import { createHash, randomUUID } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

export const studioBuild = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 10) || randomUUID().slice(0, 8);
const world = fileURLToPath(new URL("../public/world/", import.meta.url));
const names = {
  kordi: "코르디", "crown-fire": "왕관 불꽃", "concert-garden": "콘서트 정원", encore: "앙코르 무대",
  yeoul: "여울마을", "yeoul-keepers": "조율사 루미와 약사 모아", meadow: "바람꽃 초원", "meadow-hunt": "새싹 슬라임과 검", "bell-lamb": "방울양", pasture: "노을방울 목장", "hall-falls": "하프 폭포", "hall-trees": "그랜드 홀 나무", "music-cathedral": "성당 악기",
  "music-lounge": "라운지 악기", "music-neon": "네온 거리 악기", "neon-architecture": "네온 건물",
  "neon-rooftop": "레코드숍 옥상", "neon-salon": "프리즘 미용실", "neon-street": "네온 거리 소품",
  "piano-tabby": "피아노 고양이", "travel-stones": "워프 스톤", "workshop-toolbox": "작업실 도구함",
  "world-waypoints": "월드 길목 표석",
};

function geometryStats(bytes) {
  const json = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  // Count each original vertex/index/morph buffer view once, even for repeated meshes.
  const views = new Set();
  const counts = json.meshes.map(mesh => mesh.primitives.reduce((sum, p) => {
    for (const index of [p.indices, p.extras?.kordiLodIndex, ...Object.values(p.attributes), ...(p.targets ?? []).flatMap(Object.values)]) {
      const accessor = json.accessors[index];
      if (accessor?.bufferView != null) views.add(accessor.bufferView);
      if (accessor?.sparse) {
        views.add(accessor.sparse.indices.bufferView);
        views.add(accessor.sparse.values.bufferView);
      }
    }
    const count = json.accessors[p.indices ?? p.attributes.POSITION].count;
    if (p.mode === 5 || p.mode === 6) return sum + Math.max(0, count - 2);
    return sum + ((p.mode ?? 4) === 4 ? Math.floor(count / 3) : 0);
  }, 0));
  function visit(index) {
    const node = json.nodes[index];
    const attributes = node.extensions?.EXT_mesh_gpu_instancing?.attributes;
    const instances = attributes ? json.accessors[Object.values(attributes)[0]].count : 1;
    return (counts[node.mesh] ?? 0) * instances + (node.children ?? []).reduce((sum, id) => sum + visit(id), 0);
  }
  const roots = json.scenes?.[json.scene ?? 0]?.nodes;
  const triangles = roots ? roots.reduce((sum, id) => sum + visit(id), 0) : counts.reduce((a, b) => a + b, 0);
  const geometryBytes = [...views].reduce((sum, id) => sum + json.bufferViews[id].byteLength, 0);
  return { triangles, geometryBytes };
}

// Index the public game distribution only. No studio sessions, uploads or server paths.
export function studioCatalog(root = world) {
  const messages = ["ko", "en"].map(lang =>
    JSON.parse(readFileSync(new URL("../src/shared/config/messages/" + lang + ".json", import.meta.url), "utf8")));
  const entries = [];
  function visit(prefix) {
    for (const file of readdirSync(join(root, prefix), { withFileTypes: true })) {
      if (file.name.startsWith(".") || file.isSymbolicLink()) continue;
      const path = prefix + file.name;
      if (file.isDirectory()) { visit(path + "/"); continue; }
      if (!file.isFile() || !/\.glb$/i.test(path)) continue;
      const id = file.name.slice(0, -4);
      const category = path.startsWith("fish/") ? "fish" : path.startsWith("wardrobe/") ? "wardrobe" : "world";
      const [ko, en] = messages.map((m, i) => {
        const text = category === "fish" ? m.neonFishing[id] :
          m.tailor.items[id]?.name ?? m.character.hat[id] ?? m.character.accessory[id];
        return typeof text === "string" ? text : (!i && Object.hasOwn(names, id) && names[id]) || id.replaceAll("-", " ");
      });
      const poster = (category === "fish" ? ["fish"] : category === "wardrobe" ? ["wardrobe/icons", "tailor"] : [])
        .map(dir => dir + "/" + id + ".webp").find(name => existsSync(join(root, name)));
      const bytes = readFileSync(join(root, path));
      entries.push({ id, path, category, ko, en, poster, bytes: bytes.length, ...geometryStats(bytes),
        revision: createHash("sha256").update(bytes).digest("hex").slice(0, 16) });
    }
  }
  visit("");
  entries.sort((a, b) => a.path.localeCompare(b.path, "en"));
  const regions = { ko: messages[0].home.world.regions, en: messages[1].home.world.regions };
  const revision = createHash("sha256").update(JSON.stringify({ entries, regions })).digest("hex").slice(0, 12);
  return { build: studioBuild, revision, entries, regions };
}

// Next's public directory is deployed separately from the game. Copy only rendered game resources.
export function prepareStudioPublic(folder) {
  mkdirSync(folder, { recursive: true });
  cpSync(world, join(folder, "world"), { recursive: true,
    filter(source) {
      const stat = lstatSync(source);
      return !basename(source).startsWith(".") && !stat.isSymbolicLink() &&
        (stat.isDirectory() || /\.(glb|webp|svg|png|jpe?g)$/i.test(source));
    },
  });
  writeFileSync(join(folder, "studio-catalog.json"), JSON.stringify(studioCatalog()));
}
