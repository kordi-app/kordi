const { app, BrowserWindow, ipcMain, net, protocol, session } = require("electron");
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const origin = "app://kordi";
const renderer = path.join(__dirname, "renderer");
const barCounts = { pop: 4, jazz: 3, rnb: 4, pop8: 8, jazz2: 4 };
for (let key = 0; key < 12; key++) {
  for (const [stage, bars] of Object.entries({ intro: 4, a: 3, b: 3, long: 4, short: 2 })) {
    barCounts["j" + stage + key] = bars;
  }
}
const outcomes = new Set(["onTime", "late", "tryAgain"]);

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function trusted(url) {
  return typeof url === "string" && (url === origin || url.startsWith(origin + "/"));
}

function createWindow() {
  const window = new BrowserWindow({
    title: "Kordi",
    width: 1060,
    height: 780,
    minWidth: 640,
    minHeight: 520,
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!trusted(url)) event.preventDefault();
  });
  void window.loadURL(origin + "/index.html");
}

app.whenReady().then(() => {
  const db = new DatabaseSync(path.join(app.getPath("userData"), "practice.sqlite"));
  db.exec(`
    CREATE TABLE IF NOT EXISTS progress (
      lesson TEXT NOT NULL,
      mode TEXT NOT NULL,
      matched INTEGER NOT NULL,
      on_time INTEGER NOT NULL,
      practiced_at TEXT NOT NULL,
      PRIMARY KEY (lesson, mode)
    );
  `);
  const read = db.prepare("SELECT lesson, mode, matched, on_time AS onTime, practiced_at AS practicedAt FROM progress");
  const save = db.prepare(`
    INSERT INTO progress VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(lesson, mode) DO UPDATE SET
      matched = MAX(progress.matched, excluded.matched),
      on_time = MAX(progress.on_time, excluded.on_time),
      practiced_at = MAX(progress.practiced_at, excluded.practiced_at)
  `);
  function authorize(event) {
    if (!event.senderFrame || !trusted(event.senderFrame.url)) throw new Error("Invalid sender");
  }
  ipcMain.handle("progress:list", (event) => {
    authorize(event);
    return read.all();
  });
  ipcMain.handle("progress:save", (event, lesson, mode, results) => {
    authorize(event);
    if (typeof lesson !== "string" || !Object.hasOwn(barCounts, lesson) ||
        (mode !== "guided" && mode !== "play") || !Array.isArray(results) ||
        results.length !== barCounts[lesson] || !results.every((result) => outcomes.has(result))) {
      throw new Error("Invalid practice result");
    }
    save.run(lesson, mode, results.filter((result) => result !== "tryAgain").length,
      results.filter((result) => result === "onTime").length, new Date().toISOString());
    return read.all();
  });
  protocol.handle("app", (request) => {
    const url = new URL(request.url);
    const file = path.resolve(renderer, "." + decodeURIComponent(url.pathname));
    if (url.hostname !== "kordi" || !file.startsWith(renderer + path.sep)) {
      return new Response(null, { status: 404 });
    }
    return net.fetch(pathToFileURL(file).href);
  });
  session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    permission === "midi" && trusted(requestingOrigin),
  );
  session.defaultSession.setPermissionRequestHandler((_contents, permission, respond, details) =>
    respond(permission === "midi" && trusted(details.requestingUrl)),
  );
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  app.once("will-quit", () => db.close());
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
