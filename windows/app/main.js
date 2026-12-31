// SPDX-License-Identifier: AGPL-3.0-or-later
// Song Spark for Windows: shows the app (www) in a window that NVDA, JAWS and Narrator can read, and gives
// it the clipboard and the Music folder. It never uses the internet. Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const { app, BrowserWindow, Menu, ipcMain, session, clipboard } = require("electron");
const path = require("path"), fs = require("fs");
if (!app.requestSingleInstanceLock()) app.quit();
// Tests only (never set on a real computer): no sound is heard, no speech, and a self-test.
const TEST = process.env.BP_TEST === "1";
if (TEST) { app.commandLine.appendSwitch("mute-audio"); app.commandLine.appendSwitch("disable-speech-api"); }
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
let win = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
ipcMain.on("reader", e => { e.returnValue = app.accessibilitySupportEnabled; });
ipcMain.on("test", e => { e.returnValue = TEST; });
const methods = {
  quit: () => { app.quit(); return true; },
  clipWrite: async a => { await clipboard.writeText(String(a.text || "").slice(0, 20000)); return true; },
  // Saves in Music, Song Spark. A file that is there already is never replaced.
  save: a => {
    const m = /^([\w -]{1,60})\.(wav|mid|txt)$/.exec(a.name || ""); if (!m || !(a.bytes instanceof Uint8Array)) throw new Error("bad file");
    const dir = path.join(app.getPath("music"), "Song Spark"); fs.mkdirSync(dir, { recursive: true });
    let file = a.name; for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = m[1] + " " + i + "." + m[2];
    fs.writeFileSync(path.join(dir, file), a.bytes, { flag: "wx" }); return file;
  },
  shot: async a => { if (!TEST || !process.env.BP_SHOTS || !/^[\w-]+$/.test(a.name || "")) return false; const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(process.env.BP_SHOTS, a.name + ".png"), img.toPNG()); return true; }
};
ipcMain.handle("host", (_e, method, args) => { const f = Object.prototype.hasOwnProperty.call(methods, method) ? methods[method] : null; if (!f) throw new Error("unknown"); return f(args || {}); });
if (process.platform === "win32") app.setAppUserModelId("org.sona.SongSpark");
app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false));
  // No Edit menu: its keys would take Control C, V and Z away from the lyrics. Text boxes have them anyway.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "&File", submenu: [{ role: "quit", label: "E&xit" }] },
    { label: "&View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { role: "togglefullscreen" }] }
  ]));
  win = new BrowserWindow({ width: 1000, height: 860, title: "Song Spark", icon: path.join(__dirname, "icon.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", e => e.preventDefault());
  if (TEST) win.webContents.on("console-message", e => { if (e.level === "error" || e.level === "warning") console.log("SELFTEST console: " + e.message); });
  win.loadFile(path.join(__dirname, "www", "index.html"));
  if (TEST && process.env.BP_SELFTEST) win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript("window.appSelfTest()", true).then(r => { console.log("SELFTEST " + r); app.quit(); }, e => { console.log("SELFTEST FAILED " + e); app.exit(1); });
  });
});
app.on("window-all-closed", () => app.quit());
