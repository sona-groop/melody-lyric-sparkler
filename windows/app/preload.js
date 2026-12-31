// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Melody Lyric Sparkler for Windows: the only things the window may ask of Windows.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("AppHost", {
  platform: "windows",
  call: (method, args) => ipcRenderer.invoke("host", method, args),
  screenReader: () => ipcRenderer.sendSync("reader"),
  hasKey: ipcRenderer.sendSync("hasKey"),
  chiaki: ipcRenderer.sendSync("chiaki"),
  onChiaki: f => { ipcRenderer.on("chiaki", (_e, what, value) => f(what, value)); },
  testAI: ipcRenderer.sendSync("testAI"),
  testChiaki: ipcRenderer.sendSync("testChiaki"),
  test: ipcRenderer.sendSync("test")
});
