// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Sparkler for Windows, Android and a web browser. The app itself (song.js), the lyrics,
// the tunes and the sounds are shared with Linux; this file shows the pages, plays, speaks, copies and saves.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const $ = id => document.getElementById(id);   // store.js read the songs, and then it started this file
// ---- The host: Windows (Electron), Android, or nothing (a web page)
const host = (() => {
  if (window.AppHost) return window.AppHost;
  const n = window.AppNative;
  if (n && n.request) {
    const waiting = {}; let next = 1;
    window.appReply = (id, ok, data) => { const w = waiting[id]; if (!w) return; delete waiting[id]; let v = data; try { v = JSON.parse(data); } catch (e) { /* text */ } ok ? w.res(v) : w.rej(new Error(String(v))); };
    return { platform: "android", call: (m, a) => new Promise((res, rej) => { const id = next++; waiting[id] = { res, rej }; n.request(id, m, JSON.stringify(a || {})); }), screenReader: () => !!(n.isScreenReaderOn && n.isScreenReaderOn()) };
  }
  return { platform: "web", screenReader: () => true, call: () => Promise.reject(new Error("not here")) };
})();
const WINDOWS = host.platform === "windows", ANDROID = host.platform === "android", TEST = !!host.test;
const player = { cur: null, note: null, sound: null, buf: null, job: null };
const plat = { name: host.platform, canQuit: WINDOWS, position: () => position(), saveTo: WINDOWS ? "The file goes in your Music folder, in the folder Melody Sparkler." : ANDROID ? "The phone asks where to put the file." : "The browser puts the file with your downloads." };
// The key for the AI is kept apart from the songs: by Windows or Android, or on a web page in this browser.
const KEYNAME = "song-spark-ai-key"; plat.local = WINDOWS;
plat.mic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.indexedDB); plat.neural = WINDOWS && !!host.chiaki && host.chiaki !== "never"; plat.chiaki = host.chiaki === "ready" ? "ready" : "none";
plat.hasKey = WINDOWS ? !!host.hasKey : ANDROID ? !!(window.AppNative.hasKey && window.AppNative.hasKey()) : (() => { try { return !!localStorage.getItem(KEYNAME); } catch (e) { return false; } })();
const G = SS.newApp(STORE.first, plat, PEOPLE.first); STORE.first = PEOPLE.first = null;
function persist() { G.dirty = false; if (!G.gate) STORE.save(G.store); }
function watch() { STORE.onbad = () => { STORE.onbad = null; setTimeout(() => run(SS.act(G, "store:bad")), 0); }; PEOPLE.at.onbad = STORE.onbad; } watch();
// Somebody signs in: from here on, their own place is used.
async function enter(slot) {
  if (G.dirty) persist(); await STORE.sure(); const next = makeStore(slot); let data = null, bad = false; try { data = await next.load(); bad = next.lost; } catch (e) { bad = true; } if (!bad) { STORE = next; watch(); } run(SS.act(G, "u:entered", { data, bad }));
}
async function dropPlace(slot) { const old = STORE.slot === slot ? STORE : makeStore(slot); if (old !== STORE) await old.load().catch(() => {}); await old.drop(); for (const n of ["song-shaker", "melody-tracks"]) indexedDB.deleteDatabase(n + (slot ? "-" + slot : "")); }
// ---- My tracks: the sound of every finished song, packed as FLAC, in a place of its own.
const shelf = (how, f, slot = STORE.slot) => new Promise((res, rej) => { const o = indexedDB.open("melody-tracks" + (slot ? "-" + slot : ""), 1); o.onupgradeneeded = () => o.result.createObjectStore("tracks"); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction("tracks", how), q = f(t.objectStore("tracks")); t.oncomplete = () => { o.result.close(); res(q.result); }; t.onerror = t.onabort = () => { o.result.close(); rej(t.error || new Error("no room")); }; }; });
// A little at a time, so the page and the screen reader go on working.
async function slowly(job, going) { for (;;) { const t = performance.now(); while (performance.now() - t < 12) if (job.step()) return true; await new Promise(r => setTimeout(r, 0)); if (going && !going()) return false; } }
let keeping = Promise.resolve(), opening = null;
function keepTrack(id, sound) {
  keeping = keeping.then(async () => { let ok = false, size = 0; try { const job = STR.pack(sound); sound = null; await slowly(job); size = job.bytes.length; await shelf("readwrite", s => s.put(new Blob([job.bytes]), id)); ok = true; } catch (e) { console.log("track: " + e); } run(SS.act(G, "track:kept", { id, ok, size })); });
}
async function openTrack(id) {
  const me = opening = {}; let ok = false; try { const b = await shelf("readonly", s => s.get(id)), job = STR.open(new Uint8Array(await b.arrayBuffer())); if (!await slowly(job, () => opening === me)) return; if (opening !== me) return; stopSong(); player.job = null; player.sound = job.sound; player.buf = null; ok = true; } catch (e) { console.log("track: " + e); } if (opening !== me) return; opening = null; run(SS.act(G, "track:opened", { id, ok }));
}
function cleanTracks(ids) { if (window.indexedDB) shelf("readwrite", s => { const q = s.getAllKeys(); q.onsuccess = () => q.result.forEach(k => { if (!ids.includes(k)) s.delete(k); }); return q; }).catch(() => {}); }

// ---- Sound
let ac = null; const uiBuf = {};
function audio() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; try { ac = new A({ sampleRate: CSY.RATE }); } catch (e) { try { ac = new A(); } catch (e2) { return null; } } } if (ac.state === "suspended") ac.resume(); return ac; }
function buffer(b) { const x = ac.createBuffer(2, b.l.length, CSY.RATE); x.copyToChannel(b.l, 0); x.copyToChannel(b.r, 1); return x; }
function source(b, vol) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(ac.destination); s.gainNode = g; return s; }
function fade(s, secs) { if (!s) return; try { s.gainNode.gain.setTargetAtTime(0, ac.currentTime, secs / 3); s.stop(ac.currentTime + secs * 2); } catch (e) { /* it is over */ } }
const vol = () => G.S.volume / 80;
function once(sound) { if (!audio()) return; fade(player.note, 0.05); player.note = source(buffer(sound), vol()); player.note.start(); }
function playUi(name) { if (!audio()) return; if (!uiBuf[name]) uiBuf[name] = buffer(CSY.ui(name)); source(uiBuf[name], vol() * 0.7).start(); }
function position() { const c = player.cur; return c ? Math.max(0, ac.currentTime - c.t0) + c.from : 0; }
function playSong(from) {
  stopSong(); if (!audio() || !player.sound) return; fade(player.note, 0.05); player.note = null; if (!player.buf) player.buf = buffer(player.sound);
  const s = source(player.buf, vol()), c = { s, t0: ac.currentTime + 0.03, from }; s.onended = () => { if (player.cur === c) { player.cur = null; if (taking) { finish(true); return; } run(SS.act(G, "ended")); } }; s.start(c.t0, from); player.cur = c;
}
function stopSong() { const c = player.cur; player.cur = null; if (c) fade(c.s, 0.06); }
// The song is made a little at a time, so the page and the screen reader go on working.
const lines = {};   // what Chiaki sang, kept for the next time
function makeSong(plan) {
  stopSong(); player.sound = player.buf = null; const me = player.job = {}; let shown = 0; const going = () => player.job === me, bad = e => { if (!going()) return; console.error("making: " + e); player.job = null; singStop(); run(SS.act(G, "made", false)); }, rest = () => new Promise(r => setTimeout(r, 0));
  const kind = plan.guide ? null : (SST.who(plan.singer) || {}).kind, share = kind === "neural" ? 0.9 : kind ? 0.5 : 0, tell = part => { const pct = Math.floor(part * 10) * 10; if (pct !== shown && going()) { shown = pct; run(SS.act(G, "progress", pct)); } };
  lines.going = going; lines.rest = rest; lines.progress = p => tell(p * share); lines.take = take; lines.run = plat.neural && plat.chiaki === "ready" && kind ? (m, f, k) => host.call("sing", { m, f, k }) : null;
  setTimeout(() => SST.voices(plan, lines).then(ok => {
    if (kind) singStop(); if (!ok || !going()) return; const job = SST.job(plan);
    const on = () => { if (!going()) return; let ok = false; try { const t = performance.now(); while (!ok && performance.now() - t < 30) ok = job.step(); } catch (e) { bad(e); return; } if (ok) { player.job = null; player.sound = job.sound; run(SS.act(G, "made", true)); return; } tell(share + job.done() * (1 - share)); setTimeout(on, 0); }; on();
  }).catch(bad), 20);
}
function singStop() { if (plat.neural) host.call("singStop", {}).catch(() => {}); }
if (host.onChiaki) host.onChiaki((what, value) => run(SS.act(G, "chiaki:" + what, value)));
// ---- Your recordings: kept in this app or browser, on this device.
const box = (how, f) => new Promise((res, rej) => { const o = indexedDB.open("song-shaker" + (STORE.slot ? "-" + STORE.slot : ""), 1); o.onupgradeneeded = () => o.result.createObjectStore("voices"); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction("voices", how), q = f(t.objectStore("voices")); t.oncomplete = () => { o.result.close(); res(q.result); }; t.onerror = t.onabort = () => { o.result.close(); rej(t.error); }; }; });
const take = id => box("readonly", s => s.get(id)).then(b => SSY.unpack(b)).catch(() => null);
function cleanVoices(keep) { if (plat.mic) box("readwrite", s => { const q = s.getAllKeys(); q.onsuccess = () => q.result.forEach(k => { if (!keep.includes(k)) s.delete(k); }); return q; }).catch(() => {}); }
// ---- The microphone. It is only on between start and stop.
const mic = {
  async start() {
    mic.stop(); const me = mic.now = { all: [], n: 0, t0: 0, fed: 0 }, st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); if (mic.now !== me) { st.getTracks().forEach(t => t.stop()); return null; }
    me.st = st; me.src = ac.createMediaStreamSource(st); me.pr = ac.createScriptProcessor(4096, 1, 1); me.mute = ac.createGain(); me.mute.gain.value = 0;
    me.pr.onaudioprocess = ev => { const x = new Float32Array(ev.inputBuffer.getChannelData(0)), t = ac.currentTime; if (!me.n) me.t0 = t - x.length / ac.sampleRate; const gap = Math.round((t - me.t0) * ac.sampleRate) - me.n - x.length; if (gap > 8192) { me.all.push(new Float32Array(gap)); me.n += gap; } me.all.push(x); me.n += x.length; if (me.heard) me.heard(x); };
    me.src.connect(me.pr); me.pr.connect(me.mute).connect(ac.destination); return me;
  },
  sound(me, from) { const x = new Float32Array(me.n); let at = 0; for (const b of me.all) { x.set(b, at); at += b.length; } const y = x.subarray(Math.min(x.length, Math.round(from * ac.sampleRate))); return ac.sampleRate === 48000 ? y : SSN.resample(y, ac.sampleRate, 48000); },
  stop() { const m = mic.now; mic.now = null; if (!m || !m.st) return; m.pr.onaudioprocess = null; m.src.disconnect(); m.pr.disconnect(); m.st.getTracks().forEach(t => t.stop()); }
};
// Says a line with the voice of the app, and waits until it is said: a screen reader does not tell when it is ready.
function sayLine(text) {
  const el0 = $("status"); el0.setAttribute("aria-live", "off"); el0.textContent = text; if (!text || G.S.talk === "off" || TEST) return new Promise(r => setTimeout(r, 30)); const long = 1500 + text.split(/\s+/).length * 420 / G.S.rate;
  if (ANDROID) { window.AppNative.speak(text, G.S.rate, true); return new Promise(r => { const t0 = Date.now(), on = setInterval(() => { const d = Date.now() - t0; if ((d > 600 && !(window.AppNative.isSpeaking && window.AppNative.isSpeaking())) || d > long * 2.5) { clearInterval(on); r(); } }, 100); }); }
  return new Promise(r => { let over = false; const end = () => { if (!over) { over = true; r(); } }; if (!window.speechSynthesis) { el0.setAttribute("aria-live", "polite"); el0.textContent = text + "\u00a0"; setTimeout(end, long); return; } speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = G.S.rate; u.lang = "en-US"; u.onend = u.onerror = end; speechSynthesis.speak(u); setTimeout(end, long * 2); });
}
// A line: the app says it, a beep, you read, and silence ends it. A song: the band plays, and you sing.
let taking = null;
async function record(q) {
  finish(false); const T = taking = { id: q.id, song: q.mode === "song", from: 0, at: 0, ear: SSY.ear() }, here = () => taking === T; audio();
  if (q.text) { await sayLine(q.text); await new Promise(r => setTimeout(r, 120)); } if (!here()) return; let m = null; try { m = await mic.start(); } catch (e) { console.log("microphone: " + e.name); } if (!here()) return; if (!m) { answer(T, { why: "mic" }); return; } T.m = m;
  T.wait = setTimeout(() => { if (here() && !m.n) answer(T, { why: "mic" }); }, 5000);
  m.heard = x => {
    if (!here()) return; if (!T.on) { T.on = true; if (T.song) { playSong(0); T.at = player.cur.t0 + (ac.outputLatency || ac.baseLatency || 0) + 0.02 - m.t0; } else { playUi("on"); T.from = m.n / ac.sampleRate + 0.35; } return; }
    if (T.song || m.n / ac.sampleRate < T.from) return; const r = T.ear.feed(ac.sampleRate === 48000 ? x : SSN.resample(x, ac.sampleRate, 48000)); if (r) { m.heard = null; if (r === "done") playUi("off"); setTimeout(() => { if (here()) { if (r === "done") finish(true); else answer(T, { ok: false }); } }, 0); }
  };
}
function finish(keep) {
  const T = taking; if (!T) return; if (!keep) { taking = null; clearTimeout(T.wait); mic.stop(); if (window.speechSynthesis) speechSynthesis.cancel(); if (ANDROID && window.AppNative.stop) window.AppNative.stop(); return; }
  if (!T.on) { answer(T, { ok: false }); return; } const x = mic.sound(T.m, T.from), r = SSY.check(x); r.at = T.at; if (!r.ok) { answer(T, r); return; } mic.stop(); stopSong(); clearTimeout(T.wait);
  box("readwrite", s => s.put(SSY.pack(x), T.id)).catch(e => { console.log("recording: " + e); r.ok = false; }).then(() => { if (taking === T) answer(T, r); });
}
function answer(T, r) { taking = null; clearTimeout(T.wait); mic.stop(); stopSong(); setTimeout(() => run(SS.act(G, "rec", Object.assign(r, { id: T.id }))), 0); }
// The AI helper. Windows and Android take the request there; a web page asks Claude itself.
let asking = null;
function keepKey(k) { if (WINDOWS || ANDROID) { host.call("keyKeep", { key: k }).catch(() => run(SS.act(G, "ai:lost"))); return; } try { if (k) localStorage.setItem(KEYNAME, k); else localStorage.removeItem(KEYNAME); } catch (e) { setTimeout(() => run(SS.act(G, "ai:lost")), 0); } }
function stopAI(over) { const a = asking; asking = null; if (!a) return; clearInterval(a.tick); if (over) return; if (a.ctl) a.ctl.abort(); else host.call("aiStop", {}).catch(() => {}); }
async function webAI(q, ctl) {
  let key = null; try { key = localStorage.getItem(KEYNAME); } catch (e) { key = null; } if (q.to !== "claude") return { error: "offline" }; if (!key) return { error: "nokey" }; let slow = false; const t = setTimeout(() => { slow = true; ctl.abort(); }, q.secs * 1000);
  const head = { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" }; if (q.beta) head["anthropic-beta"] = q.beta;
  try { const r = await fetch("https://api.anthropic.com" + q.path, { method: q.method, headers: head, body: q.body ? JSON.stringify(q.body) : undefined, signal: ctl.signal, redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" }); return { status: r.status, text: await r.text() }; } catch (e) { return { error: slow ? "slow" : "offline" }; } finally { clearTimeout(t); }
}
function askAI(q) {
  stopAI(); const web = !(WINDOWS || ANDROID), me = asking = { ctl: web ? new AbortController() : null, tick: setInterval(() => run(SS.act(G, "ai:still")), q.secs > 1000 ? 60000 : 15000) };
  (web ? webAI(q, me.ctl) : host.call("ai", q)).catch(() => ({ error: "offline" })).then(r => { if (asking !== me) return; stopAI(true); run(SS.act(G, "ai:got", Object.assign({}, r, { id: q.id }))); });
}
let duckTimer = 0;
function duck(text) { if (!G.S.duck || !player.cur || mode() === "off") return; const g = player.cur.s.gainNode.gain; g.setTargetAtTime(vol() * 0.3, ac.currentTime, 0.05); clearTimeout(duckTimer); duckTimer = setTimeout(() => { if (player.cur) player.cur.s.gainNode.gain.setTargetAtTime(vol(), ac.currentTime, 0.15); }, Math.min(6000, 600 + text.split(/\s+/).length * 330)); }

// ---- Speaking: your screen reader (it reads the line at the bottom), or the computer's own voice
const mode = () => G.S.talk === "auto" ? (host.screenReader() ? "reader" : "voice") : G.S.talk;
let odd = false;
function status(text) { odd = !odd; $("status").setAttribute("aria-live", mode() === "reader" ? "polite" : "off"); $("status").textContent = text + (odd ? "" : "\u00a0"); }
function speak(text, urgent) {
  if (ANDROID && window.AppNative.speak) window.AppNative.speak(text, G.S.rate, !!urgent);
  else if (window.speechSynthesis && !TEST) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = G.S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function say(text, urgent, force) { status(text); duck(text); if (mode() === "voice" || (force && mode() === "off")) speak(text, urgent); }

// ---- What the app asks for
let said = false;
function run(evs, fromRow) {
  said = false;
  for (const e of evs || []) {
    if (e.say) { say(e.say, e.urgent || !said, e.force); said = true; }
    if (e.status) status(e.status);
    if (e.ui) playUi(e.ui);
    if (e.stop) stopSong();
    if (e.play) playSong(e.play.from);
    if (e.once) once(SST.render(e.once));
    if (e.unmake) { player.job = null; singStop(); }
    if (e.recs && !STORE.lost) cleanVoices(e.recs);
    if (e.tracks && !STORE.lost) cleanTracks(e.tracks);
    if (e.keep) keepTrack(e.keep, player.sound);
    if (e.open) openTrack(e.open);
    if (e.unopen) opening = null;
    if (e.untrack) shelf("readwrite", s => s.delete(e.untrack)).catch(() => {});
    if (e.people) PEOPLE.save(e.people);
    if (e.enter !== undefined) enter(e.enter);
    if (e.drop !== undefined) dropPlace(e.drop).catch(() => {});
    if (e.keepnow) { persist(); STORE.sure().then(ok => run(SS.act(G, "now:done", ok))); }
    if (e.unrec) finish(e.unrec === "keep");
    if (e.rec) record(e.rec);
    if (e.hearrec) take(e.hearrec).then(x => { if (x) once({ l: x, r: x }); });
    if (e.chiaki) host.call("chiaki", { what: e.chiaki }).catch(() => {});
    if (e.key !== undefined) keepKey(e.key);
    if (e.unai) stopAI();
    if (e.ai) askAI(e.ai);
    if (e.make) makeSong(e.make);
    if (e.volume && player.cur) player.cur.s.gainNode.gain.value = vol();
    if (e.clip) (WINDOWS || ANDROID ? host.call("clipWrite", { text: e.clip }) : navigator.clipboard ? navigator.clipboard.writeText(e.clip) : Promise.reject()).catch(() => setTimeout(() => run(SS.act(G, "link:bad")), 0));
    if (e.save) setTimeout(() => saveFile(e), 60);
    if (e.saveall) setTimeout(() => saveAll(e.saveall), 60);
    if (e.quit) { persist(); keeping.then(() => STORE.sure()).then(() => PEOPLE.busy).then(() => host.call("quit", {})).catch(() => {}); }
  }
  if (G.dirty) persist();
  document.body.classList.toggle("contrast", !!G.S.contrast); document.body.classList.toggle("big", !!G.S.large);
  const zone = SS.takeFocus(G); if (G.pv !== shownPv) render();
  if (zone) { if (fromRow) roll(zone); else focusCell(zone); }
}
function act(a, value, fromRow) {
  audio();
  run(SS.act(G, a, value, values()), fromRow);
}
function values() { const v = {}; document.querySelectorAll("[data-entry]").forEach(e => { v[e.dataset.entry] = e.value; }); return v; }
const soundOf = async id => new Uint8Array(await (await shelf("readonly", s => s.get(id))).arrayBuffer());
function give(bytes, type, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
// All tracks, one after another. The answer tells how many really came.
async function saveAll(list) {
  let n = 0; for (const x of list) { try { const b = await soundOf(x.id); if (WINDOWS) await host.call("save", { name: x.name, bytes: b }); else { give(b, "audio/flac", x.name); await new Promise(r => setTimeout(r, 400)); } n++; } catch (e) { console.log("save: " + e); } }
  run(SS.act(G, "saved", (n === list.length ? "Saved all " + n : "Saved " + n + " of " + list.length) + " tracks, " + (WINDOWS ? "in the folder Melody Sparkler in your Music folder." : "with your downloads. If the browser asks, allow more than one file.")));
}
async function saveFile(e) {
  let answer;
  try {
    const bytes = e.save === "wav" ? CSY.wav24(player.sound) : e.save === "flac" ? await soundOf(e.track) : e.save === "mid" ? SST.midi(e.plan) : new TextEncoder().encode(e.text), type = { wav: "audio/x-wav", flac: "audio/flac", mid: "audio/midi", txt: "text/plain" }[e.save];
    if (WINDOWS) answer = "Saved as " + await host.call("save", { name: e.name, bytes }) + ".";
    else if (ANDROID) {
      await host.call("saveStart", {}); for (let i = 0; i < bytes.length; i += 393216) { let s = ""; const part = bytes.subarray(i, i + 393216); for (let j = 0; j < part.length; j += 8192) s += String.fromCharCode.apply(null, part.subarray(j, j + 8192)); await host.call("saveChunk", { data: btoa(s) }); }
      answer = await host.call("saveEnd", { name: e.name, type }) === "yes" ? "Saved as " + e.name + "." : "Not saved.";
    } else { give(bytes, type, e.name); answer = "Saved as " + e.name + ", with your downloads."; }
  } catch (err) { console.log("save: " + err); answer = "Sorry, the file could not be saved."; }
  run(SS.act(G, "saved", answer));
}

// ---- The page. When only something on it changed, only that is changed, so a screen reader stays where it is.
let shownPv = 0, shownId = "", shape = "", nodes = [];
function el(tag, props, kids) { const e = document.createElement(tag); for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else if (props[k] !== null && props[k] !== undefined) e.setAttribute(k, props[k]); } for (const c of kids || []) e.appendChild(c); return e; }
const cells = zone => { const z = document.querySelector('[data-zone="' + zone + '"]'); return z ? [...z.children] : []; };
function roll(zone) { const list = cells(zone), cur = SS.zoneCur(G, zone); list.forEach((c, i) => { c.tabIndex = i === cur ? 0 : -1; }); return list[cur]; }
function focusCell(zone) { const c = roll(zone); if (c) { c.focus(); c.scrollIntoView({ block: "nearest" }); } }
function fillCell(b, c) { b.setAttribute("aria-label", c.label); b.className = "cell" + (c.sel ? " sel" : "") + (c.black ? " black" : ""); b.textContent = ""; b.appendChild(el("b", { text: c.text, "aria-hidden": "true" })); if (c.sub) b.appendChild(el("span", { text: c.sub, "aria-hidden": "true" })); }
function newCell(z, i) { const b = el("button", { type: "button" }); b.addEventListener("click", () => act("cell:" + z, i())); return b; }
function fillZone(z, it) {
  const cur = SS.zoneCur(G, it.id);
  while (z.children.length > it.cells.length) z.lastChild.remove();
  while (z.children.length < it.cells.length) { const b = newCell(it.id, () => [...z.children].indexOf(b)); z.appendChild(b); }
  it.cells.forEach((c, i) => {
    let b = z.children[i]; if (b.getAttribute("aria-label") === c.label && b.classList.contains("sel") === !!c.sel) return;
    // The chord you are on gets a new button, so that every screen reader says its new name.
    if (i === cur && b === document.activeElement) { const n = newCell(it.id, () => [...z.children].indexOf(n)); z.insertBefore(n, b); fillCell(n, c); n.tabIndex = 0; if (!said || mode() === "reader") n.focus(); else { quiet = true; n.focus(); quiet = false; } b.remove(); b = n; } else fillCell(b, c);
  });
  roll(it.id);
}
let quiet = false, filling = false;
function fill(n, it) { filling = true; try { fillIt(n, it); } finally { filling = false; } }
function fillIt(n, it) {
  if (it.t === "button") { n.textContent = it.label; n.className = "item" + (it.main ? " main" : ""); if (it.key && it.key.length === 1) n.setAttribute("aria-keyshortcuts", it.key.toUpperCase()); if (it.desc) n.setAttribute("aria-description", it.desc); }
  else if (it.t === "text") n.textContent = it.text;
  else if (it.t === "check") n.querySelector("input").checked = !!it.value;
  else if (it.t === "choose") { const s = n.querySelector("select"), want = JSON.stringify(it.options); if (s.dataset.o !== want) { s.dataset.o = want; s.textContent = ""; it.options.forEach(o => s.appendChild(el("option", { value: String(o[0]), text: o[1] }))); } s.value = String(it.value); }
  else if (it.t === "entry" || it.t === "area") { const e = n.querySelector("input,textarea"), v = it.value || ""; if (n.turn !== it.turn) { n.turn = it.turn; e.value = ""; } if (n.given === undefined) { n.given = v; e.value = v; } else if (n.given !== v) { n.given = v; if (e.value !== v) e.value = v; } }
  else if (it.t === "zone") { n.setAttribute("aria-label", it.label); fillZone(n, it); }
}
function make(it, i) {
  let n;
  if (it.t === "button") { n = el("button", { type: "button", "data-act": it.act }); n.addEventListener("click", () => act(SS.view(G).items[i].act)); }
  else if (it.t === "text") n = el("p", { tabindex: "0" });
  else if (it.t === "check") { const c = el("input", { type: "checkbox", id: "i" + i }); c.addEventListener("change", () => act(it.act, c.checked)); n = el("div", { cls: "check" }, [c, el("label", { for: "i" + i, text: it.label })]); }
  else if (it.t === "choose") { const s = el("select", { id: "i" + i }); s.addEventListener("change", () => act(it.act, s.value)); n = el("div", { cls: "entry" }, [el("label", { for: "i" + i, text: it.label }), s]); }
  else if (it.t === "entry") { const e = el("input", { id: "i" + i, type: it.secret ? "password" : "text", autocomplete: "off", autocapitalize: it.secret ? "none" : "sentences", maxlength: it.secret ? "300" : it.long ? "160" : "60", "data-entry": it.id }); e.addEventListener("keydown", ev => { if (ev.key === "Enter" && it.submit) { ev.preventDefault(); act(it.submit); } }); n = el("div", { cls: "entry" }, [el("label", { for: "i" + i, text: it.label }), e]); }
  else if (it.t === "area") n = el("div", { cls: "entry" }, [el("label", { for: "i" + i, text: it.label }), el("textarea", { id: "i" + i, rows: it.small ? "5" : "14", autocapitalize: "sentences", "data-entry": it.id })]);
  else if (it.t === "zone") n = el("div", { role: "application", "data-zone": it.id, cls: "zone w" + it.wrap });
  else if (it.t === "row") { n = el("div", { role: "toolbar", "aria-label": it.label, cls: "row" }); it.items.forEach((b, k) => { const x = el("button", { type: "button", text: b.label, tabindex: k ? "-1" : "0", "data-act": b.act }); x.addEventListener("click", () => { [...n.children].forEach(o => { o.tabIndex = o === x ? 0 : -1; }); act(b.act, undefined, true); }); n.appendChild(x); }); }
  fill(n, it); return n;
}
const shapeOf = v => v.id + "|" + v.lines.length + "|" + v.items.map(i => i.t + ":" + (i.t === "button" || i.t === "zone" || i.t === "entry" || i.t === "area" ? "" : i.act || i.label || "")).join(",");
function render() {
  const v = SS.view(G), m = $("main"), sh = shapeOf(v), same = v.id === shownId; shownPv = G.pv; const fresh = !same && shownId; document.title = v.title + " - " + SS.NAME;
  if (sh === shape) { m.querySelector("h1").textContent = v.title; m.firstChild.setAttribute("aria-label", v.title); const ps = m.querySelectorAll(".line"); v.lines.forEach((t, i) => { if (ps[i].textContent !== t) ps[i].textContent = t; }); v.items.forEach((it, i) => fill(nodes[i], it)); return; }
  const had = same && document.activeElement ? nodes.findIndex(n => n.contains(document.activeElement)) : -1; shape = sh; shownId = v.id; m.textContent = "";
  // The page has a name, so a screen reader says it when you come in.
  const page = el("div", { role: "group", "aria-label": v.title }); m.appendChild(page); if (fresh && !said && mode() === "voice") { speak(v.title, true); said = true; }
  const h = el("h1", { text: v.title, tabindex: "-1" }); page.appendChild(h); v.lines.forEach(t => page.appendChild(el("p", { cls: "line", text: t })));
  nodes = v.items.map((it, i) => make(it, i)); nodes.forEach(n => page.appendChild(n)); window.scrollTo(0, 0);
  const zone = v.items.find(i => i.t === "zone"), pick = n => n.matches("button,p") ? n : n.querySelector('[tabindex="0"],select,input,textarea,button');
  let to = had >= 0 && nodes[had] ? pick(nodes[had]) : zone && v.items[0] === zone ? null : m.querySelector("button,select,input,textarea") || h;
  if (!to && zone) to = roll(zone.id); (to || h).focus();
}
document.addEventListener("focusin", ev => {
  const t = ev.target, z = t.parentNode && t.parentNode.dataset ? t.parentNode.dataset.zone : null; if (z && !filling) { SS.landed(G, z, [...t.parentNode.children].indexOf(t)); roll(z); }
  if (quiet) return; let text = t.getAttribute("aria-label") || (t.labels && t.labels[0] ? t.labels[0].textContent : t.textContent) || "";
  if (t.type === "checkbox") text += t.checked ? ", on" : ", off"; else if (t.tagName === "SELECT") text += ", " + (t.selectedOptions[0] || {}).text; else if (/^(INPUT|TEXTAREA)$/.test(t.tagName)) text += ", " + (t.type === "password" ? (t.value ? "filled in, not shown" : "empty") : t.value.split("\n")[0] || "empty");
  if (player.cur) duck(text); if (mode() === "voice" && text) speak(text, !said);
});
// The line that is sung now is marked in the picture.
setInterval(() => { const on = ["lines", "parts"].map(z => player.cur ? cells(z)[SS.nowAt(G, z, position())] : null).find(Boolean) || null; document.querySelectorAll(".now").forEach(c => { if (c !== on) c.classList.remove("now"); }); if (on) on.classList.add("now"); }, 150);

// ---- Keys
const NAMES = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", " ": "space", Escape: "escape", Enter: "enter", Home: "home", End: "end", Delete: "delete", Backspace: "backspace", PageUp: "pageup", PageDown: "pagedown", F1: "f1", F2: "f2", F3: "f3", F4: "f4" };
function keyName(ev) {
  let k = NAMES[ev.key]; const digit = /^Digit(\d)$/.exec(ev.code || ""), c = ev.ctrlKey || ev.metaKey;
  if (!k) k = digit && ev.shiftKey ? digit[1] : ev.key.length === 1 ? ev.key.toLowerCase() : null; if (!k || ev.altKey) return null;
  return (c ? "ctrl+" : "") + (ev.shiftKey ? "shift+" : "") + k;
}
document.addEventListener("keydown", ev => {
  const k = keyName(ev), t = document.activeElement, field = t && /^(SELECT|INPUT|TEXTAREA)$/.test(t.tagName) && t.type !== "checkbox"; if (!k) return;
  if (field && !/^(escape|f\d|ctrl\+s)$/.test(k)) return;
  const zone = t && t.parentNode && t.parentNode.dataset ? t.parentNode.dataset.zone || null : null, row = t && t.parentNode && t.parentNode.getAttribute && t.parentNode.getAttribute("role") === "toolbar" ? t.parentNode : null;
  if (row && /^(left|right|home|end)$/.test(k)) { const l = [...row.children], i = l.indexOf(t), n = k === "home" ? 0 : k === "end" ? l.length - 1 : i + (k === "left" ? -1 : 1); if (l[n]) { l[i].tabIndex = -1; l[n].tabIndex = 0; l[n].focus(); } ev.preventDefault(); return; }
  if (!zone && /^(enter|space)$/.test(k) && t && t !== document.body && !/^(H1|P)$/.test(t.tagName)) return;   // these press the button
  audio(); const evs = SS.key(G, k, zone, values()); if (evs) { ev.preventDefault(); run(evs); }
});
// The phone closed the app while you chose a place or a file; Android finished the work, and this is the answer.
window.appLate = (ok, data) => run(SS.act(G, "saved", !ok ? "Sorry, the file could not be saved." : data === "yes" ? "The file is saved." : "Not saved."));
window.appBack = () => { const v = SS.view(G); if (v.back) { act(v.back); return true; } return false; };
window.appPause = () => { if (G.place && !G.gate) persist(); if (G.rec && mic.now && mic.now.st) act("me:away"); if (G.playing) { act("play"); } };

// Your own voice, with a pretend microphone; and Chiaki, when the test has her file.
async function voiceTest({ wait, must, shot, click, label, made }) {
  const status = () => $("status").textContent, pick = (a, v) => { const i = SS.view(G).items.findIndex(x => x.act === a), s = nodes[i].querySelector("select"); must(s, "choice " + a); s.value = String(v); s.dispatchEvent(new Event("change")); }, open = async re => { for (let i = 0; i < 60 && G.rec && !mic.now; i++) await wait(50); must(mic.now, "the microphone is on"); };
  const st = await navigator.mediaDevices.getUserMedia({ audio: true }); must(st.getAudioTracks().length === 1, "the microphone is allowed"); st.getTracks().forEach(t => t.stop()); must(await navigator.mediaDevices.getUserMedia({ video: true }).then(() => false, () => true), "the camera is not");
  const P0 = SST.compose({ title: "", parts: [{ t: "verse", lines: ["Carol and Josh went down to the sea"] }] }, { style: "pop", singer: "man", seed: 1 }); P0.voc[0].notes.forEach((z, i) => { z.t = i * 0.5; z.d = 0.45; z.n = 45; }); P0.ev = []; P0.secs = 60 / P0.tempo * P0.voc[0].notes.length * 0.5 + 1.5; const b = SST.render(P0).l, x = new Float32Array(b.length + 48000 * 2.6); for (let i = 0; i < x.length; i++) x[i] = (Math.random() - 0.5) * 0.001; for (let i = 0; i < b.length; i++) x[i + 43200] += b[i] * 0.4;
  // From here on, somebody talks into the pretend microphone every time it is on.
  let voice = x; const real = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { const d = ac.createMediaStreamDestination(), s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, voice.length, 48000); s.buffer.copyToChannel(voice, 0); s.connect(d); s.start(); return d.stream; };
  act("page:music"); pick("m:singer", "meread"); click(/^P\./); must(shownId === "read" && /First read/.test(status()), "read first: " + shownId); await shot("s20-read"); click(/^R\. Start/); must(shownId === "recording", "recording"); await open(); await shot("s21-recording"); press2("Escape"); must(!taking && !mic.now && shownId === "read", "stopped, and the microphone is off");
  click(/^R\. Start/); for (let i = 0; i < 1800 && G.rec; i++) await wait(50); must(!G.rec && shownId === "read" && /^All \d+ lines are read/.test(status()), "all lines are read: " + status()); const ids = SS.recs(G); must(ids.length >= 5 && (await Promise.all(ids.map(take))).every(y => y && y.length > 48000), "kept"); await shot("s22-read"); act("me:hear"); await wait(200); must(player.note, "hear a line"); click(/^P\. Make/); await made(); must(shownId === "song" && G.playing && G.plan.lead.filter(Boolean).length >= 6, "your voice sings: " + shownId); act("play");
  act("page:music"); pick("m:singer", "mesing"); click(/^R\. /); must(shownId === "sing", "the page to sing"); click(/^R\. Start/); await made(); must(shownId === "recording" && G.rec.mode === "sing", "recording a song"); await open(); for (let i = 0; i < 200 && position() < 3; i++) await wait(50); await shot("s23-singing"); click(/^Stop, and keep/); for (let i = 0; i < 100 && G.rec; i++) await wait(50); await made(); const t = SS.song(G).voice.take; must(t && t.at > 0 && t.at < 1 && shownId === "song" && G.plan.take && !mic.now, "the song with your singing, began at " + (t && t.at)); act("play");
  voice = new Float32Array(48000 * 9); act("page:read"); act("me:one"); for (let i = 0; i < 800 && G.rec; i++) await wait(50); must(!G.rec && /I did not hear you/.test(status()), "silence: " + status()); navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", "NotAllowedError"); }; act("me:one"); for (let i = 0; i < 100 && G.rec; i++) await wait(50); must(/microphone does not work/.test(status()), "no microphone: " + status()); navigator.mediaDevices.getUserMedia = real; cleanVoices(ids.slice(0, 1)); await wait(200); must(await take(ids[0]) && !await take(ids[1]), "old recordings go");
  act("page:music"); if (plat.neural) { pick("m:singer", "chiaki"); click(/^P\./); must(shownId === "chiaki", "get Chiaki first: " + shownId); await shot("s24-chiaki"); if (host.testChiaki) { click(/^Download/); await wait(200); act("chiaki:stop"); await wait(300); click(/^Download/); for (let i = 0; i < 2400 && plat.chiaki === "getting"; i++) await wait(50); must(plat.chiaki === "ready", "she is here: " + status()); act("page:music"); const t0 = performance.now(); let beats = 0; const beat = setInterval(() => beats++, 20); click(/^P\./); for (let i = 0; i < 6000 && G.making; i++) await wait(50); clearInterval(beat); const s = (performance.now() - t0) / 1000; must(shownId === "song" && G.plan.lead.length === G.plan.voc.length, "Chiaki sings: " + status()); must(beats > s * 5, "the window goes on working: " + beats + " in " + s); console.warn("Chiaki sang " + G.plan.secs.toFixed(0) + " seconds in " + s.toFixed(0)); act("play"); act("page:chiaki"); click(/^Take Chiaki/); act("page:music"); } }
  pick("m:singer", "man"); function press2(key) { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); }
}
// Many more songs than the small place can hold, and finding one of them.
async function manyTest({ wait, must, shot, click, label }) {
  const had = G.songs.length, one = JSON.stringify(G.songs[0]); for (let i = 0; i < 8000; i++) { const s = JSON.parse(one); s.title = "Many " + i; G.songs.push(s); } act("page:mine"); act("o:double"); const n = G.songs.length; must(n === had + 8001, "songs: " + n); await STORE.busy; must(!localStorage.getItem(STORE.KEY), "too many for the small place"); const back = await STORE.load(); must(back.songs.length === n && !STORE.lost, "all songs come back: " + back.songs.length); must(SS.newApp(back, plat).songs.length === n, "and are in the app");
  const press = key => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); must(cells("mine").length <= 50, "50 at a time"); press("Home"); for (let i = 0; i < 50; i++) press("ArrowDown"); must(G.mine === 50 && / 51 of /.test(label()), "over the edge: " + label()); await shot("s30-many"); $("i" + SS.view(G).items.findIndex(x => x.id === "find")).value = "many 7777"; click(/^Find/); must(/^Many 7777/.test(label()) && cells("mine").length === 1, "found: " + label()); await shot("s31-found"); click(/^Show all/);
  G.songs.splice(had); G.cur = 0; G.mine = 0; act("page:mine"); act("o:open"); await STORE.busy; must(JSON.parse(localStorage.getItem(STORE.KEY)).songs.length === had && (await STORE.load()).songs.length === had, "small again");
}
// The AI helper, with a pretend AI on this computer (tests/fake_ai.py).
async function aiTest({ wait, must, shot, click, label, text }) {
  const box = id => document.querySelector('[data-entry="' + id + '"]'), done = async () => { for (let i = 0; i < 200 && G.asking; i++) await wait(50); must(!G.asking, "an answer in time"); await wait(60); }, status = () => $("status").textContent, pick = v => { const s = document.querySelector("select"); s.value = v; s.dispatchEvent(new Event("change")); };
  act("page:home"); click(/^3\./); must(shownId === "ai" && document.activeElement === box("idea"), "the AI page, in the box: " + label()); await shot("s12-ai"); box("idea").value = "Fishing with my grandpa"; click(/^Copy the request/); must(shownId === "aipaste", "paste page"); box("answer").value = "Sure!\n\nTitle: Blue Boat\nStyle: folk\n\n[Verse]\nOne little boat upon the bay\nIt rocked and rolled and sailed away\n\n[Chorus]\nBlue boat, blue boat, carry me\nOver the water, over the sea"; click(/^Use this song/); must(shownId === "lyrics" && SS.song(G).title === "Blue Boat", "a pasted answer");
  act("page:aiset"); pick("claude"); must(box("key").type === "password", "the key is not shown"); box("key").value = "sk-ant-wrong-0123456789"; click(/^Keep this key/); must(shownId === "asking", "it checks"); await done(); must(/did not accept the key/.test(status()), "a wrong key: " + status()); await shot("s13-set"); must(box("key"), "the box is there again"); box("key").value = "sk-ant-test-0123456789abcdef"; click(/^Keep this key/); await done(); must(/It works/.test(status()), "the right key: " + status()); must(!/sk-ant/.test(JSON.stringify(Object.assign({}, localStorage))), "the key is not with the songs");
  act("page:ai"); must(box("idea").value === "Fishing with my grandpa", "still there"); click(/^Write the lyrics/); must(shownId === "asking", "asking"); await shot("s14-asking"); await done(); must(shownId === "lyrics" && SS.song(G).title === "Fishing with Grandpa" && SS.song(G).M.style === "country" && !/Would you|Here is/.test(text()), "a song from the AI: " + text()); must(/^Verse 1\. Grandpa woke/.test(label()), "on its first line: " + label());
  click(/^H\. /); box("wish").value = "a wet cat"; click(/^Change the lyrics/); await done(); must(/big wet cat/.test(text()), "changed"); act("undo"); must(/old gray cat/.test(text()), "and back"); act("l:edit"); click(/^Ask the AI for lines/); await done(); must(shownId === "line" && label() === "We laughed until the morning light", "lines: " + label()); await shot("s15-lines"); cells("ideas")[1].click(); must(box("line").value === "The stars were singing through the night", "in the box"); act("l:leave");
  for (const [t, re] of [["BROKE", /no credit/], ["REFUSE", /did not want/]]) { act("page:ai"); box("idea").value = t; click(/^Write the lyrics/); await done(); must(shownId === "ai" && re.test(status()), t + ": " + status()); } box("idea").value = "SLOW"; click(/^Write the lyrics/); await wait(100); click(/^Stop/); must(!asking && shownId === "ai", "stopped");
  act("page:aiset"); click(/^Forget my key/); must(box("key"), "forgotten"); pick("local"); click(/^Check that it works/); await done(); must(G.S.aiLocal === "tiny:1b", "the model of Ollama: " + G.S.aiLocal + status()); act("page:ai"); box("idea").value = "my dog"; click(/^Write the lyrics/); await done(); must(shownId === "lyrics" && SS.song(G).title === "Fishing with Grandpa 2", "from Ollama: " + SS.song(G).title);
}
// My tracks, saved progress and signing in, with the real places on this device.
async function peopleTest({ wait, must, shot, click, label }) {
  const status = () => $("status").textContent, box = id => document.querySelector('[data-entry="' + id + '"]'), press = (key, o) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true }, o))), until = async (f, what) => { for (let i = 0; i < 400 && !f(); i++) await wait(25); must(f(), what + ": " + shownId + ", " + status()); }, count = slot => shelf("readonly", s => s.getAllKeys(), slot).then(k => k.length);
  await keeping; must(G.tracks.length >= 3 && G.tracks.every(t => t.size > 1e5) && await count("") === G.tracks.length, "finished songs are kept: " + G.tracks.length); act("page:home"); click(/^K\. My tracks/); must(shownId === "tracks" && cells("tracks").length === G.tracks.length, "the tracks: " + label()); press("Home"); must(G.track === 0, "the first"); await shot("s40-tracks"); press("Enter"); await until(() => G.playing && player.cur, "a track plays"); must(Math.abs(player.sound.l.length / 48000 - G.tracks[0].secs) < 5, "the whole track"); await wait(400); must(position() > 0.2, "and goes on"); press("Enter"); must(!player.cur, "and stops");
  if (WINDOWS) { for (const [re, want] of [[/^D\. /, /\.wav/], [/^F\. /, /\.flac/], [/^A\. /, new RegExp("^Saved all " + G.tracks.length + " tracks")]]) { G.saved = null; click(re); await until(() => G.saved, "saved"); must(want.test(G.saved), G.saved); } } click(/^L\. Open/); must(shownId === "lyrics", "its song"); act("play"); must(!G.making && G.opening, "not made again"); await until(() => shownId === "song" && player.cur, "the song from its track"); act("play");
  { const t = G.tracks[0], k = G.songs.length, l = SS.link(t.song); location.hash = l.slice(l.indexOf("#")); await until(() => shownId === "gift", "a link opens"); must(!location.hash && SS.song(G).parts.length === t.song.parts.length && G.songs.length <= k + 1, "the song of the link"); await shot("s45-gift"); act("page:links"); await shot("s46-links"); box("link").value = l + " "; click(/^Open this/); must(shownId === "gift" && G.songs.length <= k + 1, "pasted, and only once"); act("link:copy"); must(/is copied/.test(status()), "copied"); }
  const n = G.songs.length, m = G.tracks.length, Q = "Tr0mmel!"; press("s", { ctrlKey: true }); await until(() => /^Saved\. /.test(status()), "progress is saved"); act("page:home"); click(/^U\. Make/); box("uname").value = "Josh"; box("upass").value = Q; box("upass2").value = Q; box("uhint").value = "in German"; await shot("s41-newuser"); click(/^Make my account/); must(shownId === "home" && G.person && G.songs.length === n, "an account"); await shot("s42-home"); click(/^U\. My account/); await shot("s43-account"); click(/^Sign out/); must(shownId === "signin" && !G.songs.length, "signed out"); await shot("s44-signin"); must(!JSON.stringify(Object.assign({}, localStorage)).includes(Q), "the password is kept nowhere");
  box("upass").value = "wrong"; box("upass").focus(); press("Enter"); must(G.gate && /not the password/.test(status()) && box("upass").value === "" && document.activeElement === box("upass"), "a wrong password, and an empty box"); box("upass").value = Q; press("Enter"); await until(() => !G.gate, "signed in"); must(G.songs.length === n && G.tracks.length === m && shownId === "home", "everything is there"); act("u:out"); click(/^Make a new/); box("uname").value = "Carol"; click(/^Make my account/); await until(() => !G.gate, "a second account"); const slot = STORE.slot; must(slot && !G.songs.length && !G.tracks.length, "it is empty"); act("w:go"); act("page:music"); click(/^P\. Make/); await until(() => !G.making && player.cur, "her song"); act("play"); await keeping; must(await count(slot) === 1 && await count("") === m, "tracks of her own"); const back = await PEOPLE.load(); must(back.list.length === 2 && back.who === G.person, "both accounts are kept");
  act("page:account"); act("u:drop"); act("u:drop"); must(G.gate, "deleted"); await until(() => !localStorage.getItem("song-spark-" + slot), "her songs are gone"); await wait(300); must(!(await indexedDB.databases()).some(d => d.name.includes(slot)), "and her tracks"); box("upass").value = Q; click(/^Sign in/); await until(() => !G.gate, "Josh again"); must(G.songs.length === n && await count("") === m, "nothing of his is gone"); act("u:drop"); act("u:drop"); must(!G.gate && !G.person && G.songs.length === n && (await PEOPLE.load()).list.length === 0, "no accounts any more");
}
// ---- A test, for the test build: makes lyrics, changes them, makes the song, plays and saves it.
window.appSelfTest = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), must = (ok, what) => { if (!ok) throw new Error(what); }, shot = async n => { await wait(150); await host.call("shot", { name: n }).catch(() => {}); };
  const click = re => { const b = [...document.querySelectorAll("main button")].find(x => re.test(x.textContent)); must(b, "button " + re + " on " + shownId); b.focus(); b.click(); }, press = (key, o) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true }, o)));
  const label = () => document.activeElement.getAttribute("aria-label") || document.activeElement.textContent || "", text = () => SS.song(G).parts.map(p => p.lines.join("|")).join("||"), made = async () => { for (let i = 0; i < 1200 && G.making; i++) await wait(50); must(!G.making, "made in time"); }, box = id => document.querySelector('[data-entry="' + id + '"]');
  must(/^1\. Make lyrics/.test(label()), "starts on the first button: " + label()); await shot("s1-home"); click(/^1\./); must(shownId === "make", "make"); box("name").value = "Carol"; box("thing").value = "the old blue truck"; const th = document.querySelector("select"); th.value = "road"; th.dispatchEvent(new Event("change")); must(box("name").value === "Carol", "the boxes stay"); await shot("s2-make"); click(/^Write the lyrics/);
  must(shownId === "lyrics" && /Carol/.test(text()) && /the old blue truck/.test(text()), "lyrics with the name: " + text()); must(/^Verse 1\. /.test(label()), "first line: " + label()); await shot("s3-lyrics"); press("ArrowDown"); must(!/^Verse/.test(label()), "down: " + label()); const t0 = text(); press("n"); must(text() !== t0, "other lines"); press("z", { ctrlKey: true }); must(text() === t0, "undone");
  press("Enter"); must(shownId === "line" && document.activeElement === box("line"), "the box: " + label()); await shot("s4-line"); const idea = cells("ideas")[0]; if (idea) { idea.click(); must(box("line").value === idea.getAttribute("aria-label"), "an idea goes in the box"); } box("line").value = "We sang along with every song"; click(/^Hear it sung/); must(player.note, "sings one line"); click(/^Keep it/); must(shownId === "lyrics" && label() === "We sang along with every song", "kept: " + label());
  click(/^M\. Add the music/); box("genre").value = "Celtic punk"; click(/^Use this genre/); must(SS.song(G).M.genre === "Celtic punk" && document.querySelector("select").value === "own" && /Celtic punk/.test(document.querySelector("select").textContent), "a typed genre"); await shot("s5-genre"); box("genre").value = "slow zydeco"; click(/^L\. Back/); press("m"); must(SS.song(G).M.genre === "slow zydeco" && box("genre").value === "slow zydeco", "another button keeps the box"); const sel = document.querySelectorAll("select"); sel[0].value = "folk"; sel[0].dispatchEvent(new Event("change")); must(SS.song(G).M.style === "folk" && !SS.song(G).M.genre && box("genre").value === "", "style"); await shot("s5-music"); const start = performance.now(); click(/^P\. Make the song/); must(shownId === "making", "making"); await shot("s6-making"); await made(); const secs = (performance.now() - start) / 1000; must(shownId === "song" && G.playing && player.cur, "the song plays: " + shownId);
  await wait(700); const p = position(); must(p > 0.3 && p < 3, "time goes on: " + p); press("."); must(position() > p + 9, "10 seconds on: " + position()); await wait(300); must(document.querySelector(".now"), "marked"); act("play"); must(!player.cur && G.pos > 9, "stops"); act("play"); await wait(200); must(position() > 9, "goes on from there"); cells("parts")[2].click(); await wait(100); must(Math.abs(position() - SST.secOf(G.plan, G.plan.parts[2].at)) < 1.5, "from a part"); await shot("s7-song"); playSong(G.plan.secs - 0.6); for (let i = 0; i < 60 && G.playing; i++) await wait(50); must(!G.playing, "the end is noticed");
  click(/^S\. Other/); if (WINDOWS) for (const [re, end] of [[/^W\./, "wav"], [/^I\./, "mid"], [/^T\./, "txt"]]) { G.saved = null; click(re); for (let i = 0; i < 60 && !G.saved; i++) await wait(50); must(G.saved && G.saved.indexOf("." + end) > 0, "saved " + end + ": " + G.saved); } await shot("s8-save");
  act("page:write"); box("words").value = "Carol and Josh went down to the sea\nThey sang to the fish and the fish sang to me\n\nSing it again\nUnder the rain\n\nThe boat was too small and the waves were too tall\nBut nobody minded the water at all\n\nSing it again\nUnder the rain"; await shot("s9-write"); click(/^Use these words/); must(SS.song(G).parts.map(q => q.t).join() === "verse,chorus,verse,chorus" && SS.song(G).title === "Sing it again", "finds the chorus");
  for (const a of ["all", "mine", "settings", "help"]) { act("page:" + a); await shot("s10-" + a); } act("set:contrast", true); act("set:large", true); act("page:lyrics"); await shot("s11-contrast"); act("page:lyrics"); await voiceTest({ wait, must, shot, click, label, made }); if (host.testAI) await aiTest({ wait, must, shot, click, label, text }); must(JSON.parse(localStorage.getItem(STORE.KEY)).songs.length === (host.testAI ? 5 : 2), "saved songs"); await STORE.busy; must((await STORE.load()).songs.length === (host.testAI ? 5 : 2) && !STORE.lost, "and in the large place"); await manyTest({ wait, must, shot, click, label }); await peopleTest({ wait, must, shot, click, label }); return "OK 2 songs, made in " + secs.toFixed(1) + " seconds";
};
run(SS.start(G)); if (!shownId) render(); if (STORE.lost) run(SS.act(G, "store:lost")); window.addEventListener("pagehide", () => { if (G.place && !G.gate) persist(); }); // Somebody opened a link to a song. The link goes out of the address, so a reload does not open it again.
function fromLink() { const h = location.hash; if (!/^#song=/.test(h)) return; history.replaceState(null, "", location.pathname + location.search); run(SS.act(G, "link:open", h)); }
window.addEventListener("hashchange", fromLink); fromLink(); if (window.appLateWord) window.appLate(...window.appLateWord);
