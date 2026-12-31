// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler for Windows: shows the app (www) in a window that NVDA, JAWS and Narrator can read, and gives
// it the clipboard and the Music folder. The page itself never uses the internet; this file
// takes what you ask an AI to it. Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const { app, BrowserWindow, Menu, ipcMain, session, clipboard, safeStorage } = require("electron");
const path = require("path"), fs = require("fs"), chiaki = require("./chiaki.js");
// The app was called Song Spark before 1.2.0. Its songs and settings stay in that folder.
app.setPath("userData", path.join(app.getPath("appData"), "Song Spark"));
if (!app.requestSingleInstanceLock()) app.quit();
// Tests only (never set on a real computer): no sound is heard, no speech, and a self-test.
const TEST = process.env.BP_TEST === "1";
if (TEST) { app.commandLine.appendSwitch("mute-audio"); app.commandLine.appendSwitch("disable-speech-api"); app.commandLine.appendSwitch("use-fake-device-for-media-stream"); }
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
const TEST_AI = TEST && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.BP_AI_URL || "") ? process.env.BP_AI_URL : "";
let win = null, asking = null;
// The key for Claude: in a file of its own, locked by Windows for your account.
const keyFile = () => path.join(app.getPath("userData"), "ai-key");
const lock = k => TEST ? Buffer.from(k) : safeStorage.encryptString(k), unlock = b => TEST ? b.toString() : safeStorage.decryptString(b);
ipcMain.on("hasKey", e => { e.returnValue = fs.existsSync(keyFile()); });
ipcMain.on("chiaki", e => { e.returnValue = !chiaki.runs() ? "never" : chiaki.here() ? "ready" : "none"; });
ipcMain.on("testChiaki", e => { e.returnValue = TEST && !!process.env.BP_CHIAKI_FILE; });
ipcMain.on("testAI", e => { e.returnValue = !!TEST_AI; });
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
ipcMain.on("reader", e => { e.returnValue = app.accessibilitySupportEnabled; });
ipcMain.on("test", e => { e.returnValue = TEST; });
const methods = {
  quit: () => { app.quit(); return true; },
  clipWrite: async a => { await clipboard.writeText(String(a.text || "").slice(0, 20000)); return true; },
  // Saves in Music, Melody Lyric Sparkler. A file that is there already is never replaced.
  save: a => {
    const m = /^([\w -]{1,60})\.(wav|mid|txt)$/.exec(a.name || ""); if (!m || !(a.bytes instanceof Uint8Array)) throw new Error("bad file");
    const dir = path.join(app.getPath("music"), "Melody Lyric Sparkler"); fs.mkdirSync(dir, { recursive: true });
    let file = a.name; for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = m[1] + " " + i + "." + m[2];
    fs.writeFileSync(path.join(dir, file), a.bytes, { flag: "wx" }); return file;
  },
  keyKeep: a => { const k = String(a.key || ""); if (!k) { fs.rmSync(keyFile(), { force: true }); return true; } if (!/^[\x21-\x7e]{20,300}$/.test(k) || (!TEST && !safeStorage.isEncryptionAvailable())) throw new Error("not kept"); fs.writeFileSync(keyFile(), lock(k), { mode: 0o600 }); return true; },
  // One request to Claude, or to Ollama on this computer, and to nowhere else. The key only goes to Claude.
  ai: async q => {
    const base = { claude: "https://api.anthropic.com", local: "http://127.0.0.1:11434" }[q.to]; if (!base || !/^\/(v1|api)\/[a-z]+(\?limit=\d+)?$/.test(q.path) || !/^(GET|POST)$/.test(q.method)) throw new Error("unknown");
    const head = { "content-type": "application/json" }; if (q.to === "claude") { try { head["x-api-key"] = unlock(fs.readFileSync(keyFile())); } catch (e) { return { error: "nokey" }; } head["anthropic-version"] = "2026-10-21"; if (q.beta) head["anthropic-beta"] = String(q.beta); }
    if (asking) asking.abort(); const ctl = asking = new AbortController(); let slow = false; const t = setTimeout(() => { slow = true; ctl.abort(); }, Math.min(7200, Math.max(5, +q.secs || 60)) * 1000);
    try { const r = await session.fromPartition("ai").fetch((TEST_AI || base) + q.path, { method: q.method, headers: head, body: q.body ? JSON.stringify(q.body) : undefined, signal: ctl.signal, redirect: "error", credentials: "omit" }); return { status: r.status, text: (await r.text()).slice(0, 4000000) }; }
    catch (e) { return { error: slow ? "slow" : "offline" }; } finally { clearTimeout(t); if (asking === ctl) asking = null; }
  },
  chiaki: a => { if (a.what === "get") chiaki.get((k, v) => { if (win && !win.isDestroyed()) win.webContents.send("chiaki", k, v); }); else if (a.what === "stop") chiaki.stop(); else if (a.what === "drop") chiaki.drop(); return true; },
  sing: q => chiaki.sing(q),
  singStop: () => { chiaki.close(); return true; },
  aiStop: () => { if (asking) asking.abort(); return true; },
  shot: async a => { if (!TEST || !process.env.BP_SHOTS || !/^[\w-]+$/.test(a.name || "")) return false; const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(process.env.BP_SHOTS, a.name + ".png"), img.toPNG()); return true; }
};
ipcMain.handle("host", (_e, method, args) => { const f = Object.prototype.hasOwnProperty.call(methods, method) ? methods[method] : null; if (!f) throw new Error("unknown"); return f(args || {}); });
if (process.platform === "win32") app.setAppUserModelId("org.sona.MelodyLyricSparkler");
app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }));
  // The microphone, and nothing else: no camera, no place.
  const mic = (p, d) => p === "media" && !!d && !(d.mediaTypes || []).includes("video") && d.mediaType !== "video"; session.defaultSession.setPermissionRequestHandler((_w, p, done, d) => done(mic(p, d) && (d.mediaTypes || []).includes("audio"))); session.defaultSession.setPermissionCheckHandler((_w, p, _o, d) => mic(p, d));
  // No Edit menu: its keys would take Control C, V and Z away from the lyrics. Text boxes have them anyway.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "&File", submenu: [{ role: "quit", label: "E&xit" }] },
    { label: "&View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { role: "togglefullscreen" }] }
  ]));
  win = new BrowserWindow({ width: 1000, height: 860, title: "Melody Lyric Sparkler", icon: path.join(__dirname, "icon.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", e => e.preventDefault());
  if (TEST) win.webContents.on("console-message", e => { if ((e.level === "error" || e.level === "warning") && !/ScriptProcessorNode/.test(e.message)) console.log("SELFTEST console: " + e.message); });
  win.loadFile(path.join(__dirname, "www", "index.html"));
  if (TEST && process.env.BP_SELFTEST) win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript("new Promise((ok, no) => { const t = () => window.appSelfTest ? window.appSelfTest().then(ok, no) : setTimeout(t, 50); t(); })", true).then(r => { console.log("SELFTEST " + r); app.quit(); }, e => { console.log("SELFTEST FAILED " + e); app.exit(1); });
  });
});
app.on("window-all-closed", () => { chiaki.stop(); chiaki.close(); app.quit(); });
