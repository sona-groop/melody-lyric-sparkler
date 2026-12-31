// SPDX-License-Identifier: AGPL-3.0-or-later
// Song Shaker for Windows, Android and a web browser. The app itself (song.js), the lyrics,
// the tunes and the sounds are shared with Linux; this file shows the pages, plays, speaks, copies and saves.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const $ = id => document.getElementById(id), KEY = "song-spark";   // the name of the app before 1.2.0; the songs are kept under it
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
let stored = null; try { stored = JSON.parse(localStorage.getItem(KEY)); } catch (e) { stored = null; }
const player = { cur: null, note: null, sound: null, buf: null, job: null };
const plat = { name: host.platform, canQuit: WINDOWS, position: () => position(), saveTo: WINDOWS ? "The file goes in your Music folder, in the folder Song Shaker." : ANDROID ? "The phone asks where to put the file." : "The browser puts the file with your downloads." };
// The key for the AI is kept apart from the songs: by Windows or Android, or on a web page in this browser.
const KEYNAME = "song-spark-ai-key"; plat.local = WINDOWS;
plat.hasKey = WINDOWS ? !!host.hasKey : ANDROID ? !!(window.AppNative.hasKey && window.AppNative.hasKey()) : (() => { try { return !!localStorage.getItem(KEYNAME); } catch (e) { return false; } })();
const G = SS.newApp(stored, plat);
function persist() { G.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(G.store)); } catch (e) { console.log("not saved: " + e); } }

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
  const s = source(player.buf, vol()), c = { s, t0: ac.currentTime + 0.03, from }; s.onended = () => { if (player.cur === c) { player.cur = null; run(SS.act(G, "ended")); } }; s.start(c.t0, from); player.cur = c;
}
function stopSong() { const c = player.cur; player.cur = null; if (c) fade(c.s, 0.06); }
// The song is made a little at a time, so the page and the screen reader go on working.
function makeSong(plan) {
  stopSong(); player.sound = player.buf = null; const job = player.job = SST.job(plan); let shown = 0;
  const on = () => {
    if (player.job !== job) return; let ok = false;
    try { const t = performance.now(); while (!ok && performance.now() - t < 30) ok = job.step(); } catch (e) { console.log("making: " + e); player.job = null; run(SS.act(G, "made", false)); return; }
    if (ok) { player.job = null; player.sound = job.sound; run(SS.act(G, "made", true)); return; }
    const pct = Math.floor(job.done() * 10) * 10; if (pct !== shown) { shown = pct; run(SS.act(G, "progress", pct)); } setTimeout(on, 0);
  };
  setTimeout(on, 20);
}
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
    if (e.unmake) player.job = null;
    if (e.key !== undefined) keepKey(e.key);
    if (e.unai) stopAI();
    if (e.ai) askAI(e.ai);
    if (e.make) makeSong(e.make);
    if (e.volume && player.cur) player.cur.s.gainNode.gain.value = vol();
    if (e.clip) (WINDOWS || ANDROID ? host.call("clipWrite", { text: e.clip }) : navigator.clipboard ? navigator.clipboard.writeText(e.clip) : Promise.reject()).catch(() => {});
    if (e.save) setTimeout(() => saveFile(e), 60);
    if (e.quit) { persist(); host.call("quit", {}).catch(() => {}); }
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
async function saveFile(e) {
  let answer;
  try {
    const bytes = e.save === "wav" ? CSY.wav24(player.sound) : e.save === "mid" ? SST.midi(e.plan) : new TextEncoder().encode(e.text), type = { wav: "audio/x-wav", mid: "audio/midi", txt: "text/plain" }[e.save];
    if (WINDOWS) answer = "Saved as " + await host.call("save", { name: e.name, bytes }) + ".";
    else if (ANDROID) {
      await host.call("saveStart", {}); for (let i = 0; i < bytes.length; i += 393216) { let s = ""; const part = bytes.subarray(i, i + 393216); for (let j = 0; j < part.length; j += 8192) s += String.fromCharCode.apply(null, part.subarray(j, j + 8192)); await host.call("saveChunk", { data: btoa(s) }); }
      answer = await host.call("saveEnd", { name: e.name, type }) === "yes" ? "Saved as " + e.name + "." : "Not saved.";
    } else { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = e.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); answer = "Saved as " + e.name + ", with your downloads."; }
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
  else if (it.t === "entry" || it.t === "area") { const e = n.querySelector("input,textarea"), v = it.value || ""; if (n.given === undefined) { n.given = v; e.value = v; } else if (n.given !== v) { n.given = v; if (e.value !== v) e.value = v; } }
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
  if (field && !/^(escape|f\d)$/.test(k)) return;
  const zone = t && t.parentNode && t.parentNode.dataset ? t.parentNode.dataset.zone || null : null, row = t && t.parentNode && t.parentNode.getAttribute && t.parentNode.getAttribute("role") === "toolbar" ? t.parentNode : null;
  if (row && /^(left|right|home|end)$/.test(k)) { const l = [...row.children], i = l.indexOf(t), n = k === "home" ? 0 : k === "end" ? l.length - 1 : i + (k === "left" ? -1 : 1); if (l[n]) { l[i].tabIndex = -1; l[n].tabIndex = 0; l[n].focus(); } ev.preventDefault(); return; }
  if (!zone && /^(enter|space)$/.test(k) && t && t !== document.body && !/^(H1|P)$/.test(t.tagName)) return;   // these press the button
  audio(); const evs = SS.key(G, k, zone); if (evs) { ev.preventDefault(); run(evs); }
});
// The phone closed the app while you chose a place or a file; Android finished the work, and this is the answer.
window.appLate = (ok, data) => run(SS.act(G, "saved", !ok ? "Sorry, the file could not be saved." : data === "yes" ? "The file is saved." : "Not saved."));
window.appBack = () => { const v = SS.view(G); if (v.back) { act(v.back); return true; } return false; };
window.appPause = () => { if (G.playing) { act("play"); } };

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
// ---- A test, for the test build: makes lyrics, changes them, makes the song, plays and saves it.
window.appSelfTest = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), must = (ok, what) => { if (!ok) throw new Error(what); }, shot = async n => { await wait(150); await host.call("shot", { name: n }).catch(() => {}); };
  const click = re => { const b = [...document.querySelectorAll("main button")].find(x => re.test(x.textContent)); must(b, "button " + re + " on " + shownId); b.focus(); b.click(); }, press = (key, o) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true }, o)));
  const label = () => document.activeElement.getAttribute("aria-label") || document.activeElement.textContent || "", text = () => SS.song(G).parts.map(p => p.lines.join("|")).join("||"), made = async () => { for (let i = 0; i < 1200 && G.making; i++) await wait(50); must(!G.making, "made in time"); }, box = id => document.querySelector('[data-entry="' + id + '"]');
  must(/^1\. Make lyrics/.test(label()), "starts on the first button: " + label()); await shot("s1-home"); click(/^1\./); must(shownId === "make", "make"); box("name").value = "Carol"; box("thing").value = "the old blue truck"; const th = document.querySelector("select"); th.value = "road"; th.dispatchEvent(new Event("change")); must(box("name").value === "Carol", "the boxes stay"); await shot("s2-make"); click(/^Write the lyrics/);
  must(shownId === "lyrics" && /Carol/.test(text()) && /the old blue truck/.test(text()), "lyrics with the name: " + text()); must(/^Verse 1\. /.test(label()), "first line: " + label()); await shot("s3-lyrics"); press("ArrowDown"); must(!/^Verse/.test(label()), "down: " + label()); const t0 = text(); press("n"); must(text() !== t0, "other lines"); press("z", { ctrlKey: true }); must(text() === t0, "undone");
  press("Enter"); must(shownId === "line" && document.activeElement === box("line"), "the box: " + label()); await shot("s4-line"); const idea = cells("ideas")[0]; if (idea) { idea.click(); must(box("line").value === idea.getAttribute("aria-label"), "an idea goes in the box"); } box("line").value = "We sang along with every song"; click(/^Hear it sung/); must(player.note, "sings one line"); click(/^Keep it/); must(shownId === "lyrics" && label() === "We sang along with every song", "kept: " + label());
  click(/^M\. Add the music/); const sel = document.querySelectorAll("select"); sel[0].value = "folk"; sel[0].dispatchEvent(new Event("change")); must(SS.song(G).M.style === "folk", "style"); await shot("s5-music"); const start = performance.now(); click(/^P\. Make the song/); must(shownId === "making", "making"); await shot("s6-making"); await made(); const secs = (performance.now() - start) / 1000; must(shownId === "song" && G.playing && player.cur, "the song plays: " + shownId);
  await wait(700); const p = position(); must(p > 0.3 && p < 3, "time goes on: " + p); press("."); must(position() > p + 9, "10 seconds on: " + position()); await wait(300); must(document.querySelector(".now"), "marked"); act("play"); must(!player.cur && G.pos > 9, "stops"); act("play"); await wait(200); must(position() > 9, "goes on from there"); cells("parts")[2].click(); await wait(100); must(Math.abs(position() - SST.secOf(G.plan, G.plan.parts[2].at)) < 1.5, "from a part"); await shot("s7-song"); playSong(G.plan.secs - 0.6); for (let i = 0; i < 60 && G.playing; i++) await wait(50); must(!G.playing, "the end is noticed");
  click(/^S\. Save/); if (WINDOWS) for (const [re, end] of [[/^W\./, "wav"], [/^I\./, "mid"], [/^T\./, "txt"]]) { G.saved = null; click(re); for (let i = 0; i < 60 && !G.saved; i++) await wait(50); must(G.saved && G.saved.indexOf("." + end) > 0, "saved " + end + ": " + G.saved); } await shot("s8-save");
  act("page:write"); box("words").value = "Carol and Josh went down to the sea\nThey sang to the fish and the fish sang to me\n\nSing it again\nUnder the rain\n\nThe boat was too small and the waves were too tall\nBut nobody minded the water at all\n\nSing it again\nUnder the rain"; await shot("s9-write"); click(/^Use these words/); must(SS.song(G).parts.map(q => q.t).join() === "verse,chorus,verse,chorus" && SS.song(G).title === "Sing it again", "finds the chorus");
  for (const a of ["all", "mine", "settings", "help"]) { act("page:" + a); await shot("s10-" + a); } act("set:contrast", true); act("set:large", true); act("page:lyrics"); await shot("s11-contrast"); if (host.testAI) await aiTest({ wait, must, shot, click, label, text }); must(JSON.parse(localStorage.getItem(KEY)).songs.length === (host.testAI ? 5 : 2), "saved songs"); return "OK 2 songs, made in " + secs.toFixed(1) + " seconds";
};
run(SS.start(G)); if (!shownId) render();
