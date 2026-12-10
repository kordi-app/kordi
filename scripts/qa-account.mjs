import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const client = fileURLToPath(new URL("../", import.meta.url));
const server = process.env.KORDI_SERVER_DIR
  ? resolve(client, process.env.KORDI_SERVER_DIR)
  : [resolve(client, "../server"), resolve(client, "kordi-server")].find((path) => existsSync(resolve(path, "gradlew")));

if (!server || !existsSync(resolve(server, "gradlew"))) {
  console.error("Kordi API checkout not found. Set KORDI_SERVER_DIR and run pnpm qa:account again.");
  process.exitCode = 1;
} else {
  const qa = spawn("./gradlew", ["accountBrowserQa", "--console=plain"], {
    cwd: server,
    env: { ...process.env, KORDI_QA_CLIENT_DIR: client },
    stdio: "inherit",
  });
  qa.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  qa.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
  });
}
