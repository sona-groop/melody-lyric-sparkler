// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Sparkling Song Studio for Windows: gets the singer Chiaki from the page of her makers, only when you ask for her.
// The file must be exactly the one this app was tested with.
"use strict";
const { app, session, utilityProcess } = require("electron"), fs = require("fs"), path = require("path"), crypto = require("crypto"), zlib = require("zlib"), { pipeline } = require("stream/promises"), { Readable } = require("stream");
const URL_ = "https://huggingface.co/chiakic/chiaki-diffsinger/resolve/v1.8.3/Chiaki.zip", SHA = "2fe632a2b28c7151422da4b1c9d706477717b1d86bbd69615d5c3c33ad6540b3", SIZE = 451352979;
const FILES = ["files/acoustic.onnx", "files/dur.onnx", "files/linguistic-dur.onnx", "files/linguistic-pitch.onnx", "files/linguistic-variance.onnx", "files/pitch.onnx", "files/variance.onnx", "dsvocoder/chiaki_vocoder_2026.12.2.onnx", "dsvocoder/LICENSE", "dsvocoder/NOTICE.txt", "embeds/chiaki.emb", "terms.txt", "credits.txt"];
const TEST = process.env.BP_TEST === "1", dir = () => path.join(app.getPath("userData"), "chiaki-1.8.3"), RUNNER = TEST && process.env.BP_ORT ? process.env.BP_ORT : path.join(__dirname, "ort");
const here = () => fs.existsSync(RUNNER) && fs.existsSync(path.join(dir(), "terms.txt")), wipe = d => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 });
let ctl = null, proc = null, waiting = {}, next = 1;
// The files inside a zip: name, where, how long, and how it is packed.
function list(fd, size) {
  const t = Buffer.alloc(Math.min(size, 66000)); fs.readSync(fd, t, 0, t.length, size - t.length); let e = t.length - 22; while (e >= 0 && t.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error("not a zip");
  const c = Buffer.alloc(t.readUInt32LE(e + 12)); fs.readSync(fd, c, 0, c.length, t.readUInt32LE(e + 16)); const out = {}; let p = 0;
  while (p + 46 <= c.length && c.readUInt32LE(p) === 0x02014b50) { const n = c.readUInt16LE(p + 28), name = c.toString("utf8", p + 46, p + 46 + n), h = Buffer.alloc(30), at = c.readUInt32LE(p + 42); fs.readSync(fd, h, 0, 30, at); out[name.split("/").slice(1).join("/")] = { how: c.readUInt16LE(p + 10), size: c.readUInt32LE(p + 20), whole: c.readUInt32LE(p + 24), at: at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28) }; p += 46 + n + c.readUInt16LE(p + 30) + c.readUInt16LE(p + 32); } return out;
}
async function get(tell) {
  if (ctl) return; const me = ctl = new AbortController(), d = dir(), tmp = d + ".new", z = path.join(tmp, "Chiaki.zip"); let bad = "offline";
  try {
    wipe(tmp); fs.mkdirSync(tmp, { recursive: true }); if (!fs.existsSync(RUNNER)) { bad = "runner"; throw new Error(bad); } const s = fs.statfsSync(tmp); if (s.bavail * s.bsize < 1.2e9) { bad = "room"; throw new Error(bad); }
    const test = TEST && process.env.BP_CHIAKI_FILE, r = test ? null : await session.fromPartition("ai").fetch(URL_, { signal: me.signal, credentials: "omit" }); if (r && !r.ok) throw new Error("status " + r.status);
    const h = crypto.createHash("sha256"); let have = 0, last = -1; await pipeline(test ? fs.createReadStream(test) : Readable.fromWeb(r.body), async function* (src) { for await (const b of src) { h.update(b); have += b.length; const p = Math.floor(have * 97 / SIZE); if (p !== last) tell("pct", last = p); yield b; } }, fs.createWriteStream(z), { signal: me.signal });
    if (h.digest("hex") !== SHA) { bad = "sum"; throw new Error(bad); }
    const fd = fs.openSync(z, "r"); try { const all = list(fd, have); for (const n of FILES) { const e = all[n], to = path.join(tmp, ...n.split("/")); if (!e) throw new Error("missing " + n); fs.mkdirSync(path.dirname(to), { recursive: true }); const from = fs.createReadStream(z, { start: e.at, end: e.at + e.size - 1 }), w = fs.createWriteStream(to); await (e.how === 8 ? pipeline(from, zlib.createInflateRaw(), w, { signal: me.signal }) : pipeline(from, w, { signal: me.signal })); if (fs.statSync(to).size !== e.whole) throw new Error("short " + n); } } finally { fs.closeSync(fd); }
    fs.rmSync(z); wipe(d); fs.renameSync(tmp, d); ctl = null; tell("ready");
  } catch (e) { if (e && e.code === "ENOSPC") bad = "room"; if (TEST) console.log("SELFTEST chiaki: " + e); wipe(tmp); if (ctl === me) { ctl = null; tell("bad", bad); } }
}
function stop() { const c = ctl; ctl = null; if (c) c.abort(); }
function close() { const p = proc; proc = null; if (p) p.kill(); const w = waiting; waiting = {}; for (const n in w) w[n].no(new Error("stopped")); }
function sing(q) {
  if (!here()) throw new Error("not here"); if (!proc) { const p = proc = utilityProcess.fork(path.join(__dirname, "singer.js"), [dir(), RUNNER], { serviceName: "Sparkling Song Studio singer", stdio: "ignore" }); p.on("message", a => { const w = waiting[a.n]; delete waiting[a.n]; if (w) a.bad ? w.no(new Error(a.bad)) : w.yes(a.r); }); p.on("exit", () => { if (proc === p) close(); }); }
  return new Promise((yes, no) => { const n = next++; waiting[n] = { yes, no }; proc.postMessage({ n, m: q.m, f: q.f, k: q.k }); });
}
module.exports = { here, get, stop, close, sing, drop: () => { close(); wipe(dir()); }, runs: () => fs.existsSync(RUNNER) };
