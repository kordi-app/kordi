import { cp, mkdir, readFile, writeFile } from "node:fs/promises";

const desktop = new URL("../", import.meta.url);
const app = new URL("build/app/", desktop);
await mkdir(app, { recursive: true });
await cp(new URL("src/main/", desktop), app, { recursive: true });
await cp(new URL("../../public/audio/piano/", desktop), new URL("renderer/audio/piano/", app), { recursive: true });
await cp(new URL("../../public/fonts/", desktop), new URL("renderer/fonts/", app), { recursive: true });
const { version } = JSON.parse(await readFile(new URL("package.json", desktop), "utf8"));
await writeFile(new URL("package.json", app), JSON.stringify({ name: "kordi", version, main: "main.cjs" }));
