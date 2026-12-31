// SPDX-License-Identifier: AGPL-3.0-or-later
// Song Shaker: the app itself. It says what is on every page and what every key does, and gives back what
// must be played, made or said. The windows for Linux, Windows, Android and the web only show it.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SS = (function () {
"use strict";
var VERSION = "1.2.0", NAME = "Song Shaker", MAX = 200;
var clone = function (x) { return JSON.parse(JSON.stringify(x)); }, clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); }, plural = function (n, w) { return n + " " + w + (n === 1 ? "" : "s"); }, cap = function (s) { return s ? s[0].toUpperCase() + s.slice(1) : s; };
var DEFAULTS = { talk: "auto", rate: 1, duck: true, volume: 80, large: false, contrast: false, ui: true, ai: "off", aiModel: SSA.MODELS[0][0], aiLocal: "" };
var SINGERS = SSV.SINGERS.map(function (s) { return [s.id, s.name]; }).concat(SST.NOBODY), SIZES = [["short", "Short: two verses, two choruses"], ["normal", "Normal: with a bridge"], ["long", "Long"]];
var STYLES = [["any", "Let the AI choose"]].concat(SST.STYLES.map(function (x) { return [x.id, x.name]; })), longText = function (t) { return String(t || "").replace(/\s+/g, " ").trim().slice(0, 1500); };
var one = function (list, v, d) { return list.some(function (x) { return (x.id || x[0]) === v; }) ? v : d; }, obj = function (x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
var newSeed = function () { return 1 + Math.floor(Math.random() * 999999); };
function music(x, style) { x = obj(x); var st = one(SST.STYLES, x.style, one(SST.STYLES, style, "pop")), t = Math.round(x.tempo); return { style: st, singer: one(SINGERS, x.singer, "woman"), key: x.key >= 0 && x.key <= 11 ? Math.round(x.key) : -1, tempo: t >= 50 && t <= 180 ? t : 0, seed: clamp(Math.round(x.seed) || newSeed(), 1, 999999), harmony: x.harmony !== false, band: x.band >= 0 && x.band <= 120 ? Math.round(x.band) : 80 }; }
// Whatever is in the saved file, a song that comes out of here can be shown and sung.
function tidy(x, i) {
  x = obj(x); var total = 0, parts = (Array.isArray(x.parts) ? x.parts : []).map(function (p) { p = obj(p); return { t: SSL.PARTS[p.t] ? p.t : "verse", lines: (Array.isArray(p.lines) ? p.lines : []).map(function (l) { return String(l === null || l === undefined ? "" : l).replace(/\s+/g, " ").trim().slice(0, 160); }).filter(function (l) { return SSW.split(l).length && ++total <= SSL.MAXLINES; }) }; }).filter(function (p) { return p.lines.length; });
  return { title: String(x.title || "").replace(/\s+/g, " ").trim().slice(0, 60) || "Song " + (i + 1), theme: one(SSL.THEMES, x.theme, "love"), parts: parts, M: music(x.M) };
}
function newApp(stored, plat) {
  var st = obj(stored), S = Object.assign({}, DEFAULTS), saved = obj(st.S), w = obj(st.want); for (var k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) S[k] = saved[k];
  S.aiModel = one(SSA.MODELS, S.aiModel, DEFAULTS.aiModel); if (!plat || !(S.ai === "claude" || S.ai === "local" && plat.local)) S.ai = "off";
  var songs = (Array.isArray(st.songs) ? st.songs : []).slice(0, MAX).map(tidy).filter(function (s) { return s.parts.length; });
  var G = { plat: plat || {}, S: S, first: !stored, songs: songs, cur: songs.length ? clamp(Math.round(st.cur) || 0, 0, songs.length - 1) : -1, want: { theme: one(SSL.THEMES, w.theme, "love"), size: one(SIZES, w.size, "normal"), name: SSL.clean(w.name, 30), thing: SSL.clean(w.thing, 40), hook: SSL.clean(w.hook, 60), idea: longText(w.idea), style: one(STYLES, w.style, "any") }, page: "home", pv: 1, at: 0, part: 0, idea: 0, mine: 0, undo: [], redo: [], ev: [], playing: false, pos: 0, ready: null, plan: null, making: null, asking: null, asked: 0, wish: "", extra: null, models: S.aiLocal ? [S.aiLocal] : [], dirty: true };
  save(G); return G;
}
function save(G) { G.store = { app: "song-spark", v: 1, S: G.S, songs: G.songs, cur: G.cur, want: G.want }; G.dirty = true; }
// ---- Small helpers. Every one adds to G.ev, the list of what the window must do.
function out(G, e) { G.ev.push(e); }
function tell(G, text, urgent) { out(G, { say: text, urgent: !!urgent }); }
function blip(G, name) { if (G.S.ui) out(G, { ui: name }); }
function focus(G, zone) { G.focus = zone; }
function song(G) { return G.songs[G.cur] || null; }
function go(G, page) { G.page = page; G.pv++; }
function rows(s) { var r = []; s.parts.forEach(function (p, pi) { p.lines.forEach(function (_l, li) { r.push([pi, li]); }); }); return r; }
function spot(G) { var s = song(G), r = rows(s); G.at = clamp(G.at, 0, r.length - 1); return r[G.at]; }
function lineText(G) { var s = song(G), p = spot(G); return s.parts[p[0]].lines[p[1]]; }
function stamp(s) { return JSON.stringify([s.title, s.parts, s.M]); }
function isReady(G) { var s = song(G); return !!s && G.ready === stamp(s); }
// Before a change: keep how it was, for undo.
function mark(G) { G.undo.push({ s: clone(song(G)), at: G.at }); if (G.undo.length > 80) G.undo.shift(); G.redo = []; }
function changed(G) { if (G.playing) stop(G); G.pos = 0; G.pv++; save(G); }
function undo(G, a, b, word) {
  if (!song(G) || !G[a].length) { blip(G, "edge"); tell(G, "Nothing to " + word + "."); return; } var u = G[a].pop(); G[b].push({ s: clone(song(G)), at: G.at }); G.songs[G.cur] = u.s; G.at = u.at; changed(G);
  if (G.page !== "lyrics" && G.page !== "music") go(G, "lyrics"); if (G.page === "lyrics") focus(G, "lines"); tell(G, word === "undo" ? "Undone." : "Done again.");
}
function add(G, s) { if (G.songs.length >= MAX) { tell(G, "You have " + MAX + " songs, and that is the most. Delete one first."); return false; } stop(G); var base = s.title, k = 2; while (G.songs.some(function (x) { return x.title === s.title; })) s.title = base.slice(0, 55) + " " + k++; G.songs.push(s); G.cur = G.songs.length - 1; G.at = 0; G.part = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); return true; }
// ---- Playing, and making the sound
function stop(G) { if (G.playing) { var p = G.plat.position ? G.plat.position() : 0; G.pos = p || 0; } G.playing = false; out(G, { stop: true }); }
function play(G, from) { G.pos = Math.max(0, from || 0); G.playing = true; out(G, { play: { from: G.pos } }); }
// Does something with the finished sound; makes the sound first when the song is new or was changed.
function need(G, then) {
  var s = song(G); if (!s) return; if (isReady(G)) { then_(G, then); return; }
  G.playing = false; out(G, { stop: true }); G.plan = SST.compose(s, s.M); G.making = { stamp: stamp(s), then: then, pct: 0, from: G.page }; G.ready = null; go(G, "making"); tell(G, "Making your song.", true); out(G, { make: G.plan });
}
function then_(G, w) { if (w[0] === "play") { play(G, w[1]); G.pv++; } else saveNow(G, w[1]); }
function fileName(s) { return s.title.normalize("NFD").replace(/[^A-Za-z0-9 \-]/g, "").replace(/\s+/g, " ").trim().slice(0, 50) || "Song"; }
function saveNow(G, kind) { var s = song(G), n = fileName(s); if (G.playing) stop(G); tell(G, "Saving."); out(G, { save: kind, name: n + "." + kind, plan: kind === "mid" ? SST.compose(s, s.M) : null, text: kind === "txt" ? SSL.text(s) : null }); G.pv++; }
function toggle(G) { if (G.playing) { stop(G); G.pv++; return; } if (!song(G)) { tell(G, "There is no song yet. Make some lyrics first."); return; } var P = isReady(G) ? G.plan : null; need(G, ["play", P && G.pos < P.secs - 3 ? G.pos : 0]); }
function skip(G, by) { if (!isReady(G)) { blip(G, "edge"); return; } var p = clamp((G.playing && G.plat.position ? G.plat.position() : G.pos) + by, 0, G.plan.secs - 2); if (G.playing) play(G, p); else { G.pos = p; tell(G, where(G)); } }
function where(G) { if (!isReady(G)) return "The song is not made yet."; var p = G.playing && G.plat.position ? G.plat.position() : G.pos, l = SST.lineAt(G.plan, p), i = SST.partAt(G.plan, p); return G.plan.parts[i].name + (l && l.part === G.plan.parts[i].part ? ". " + l.text : "") + ". " + time(p) + " of " + time(G.plan.secs) + "."; }
function time(s) { s = Math.round(s); var m = Math.floor(s / 60); return (m ? plural(m, "minute") + " " : "") + plural(s % 60, "second"); }
// ---- The lyrics
function setLine(G, text) {
  var t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 160), s = song(G), p; if (!SSW.split(t).length) { blip(G, "edge"); tell(G, "Type some words first."); return false; }
  if (G.adding) { if (rows(s).length >= SSL.MAXLINES) { tell(G, "A song has at most " + SSL.MAXLINES + " lines."); return false; } mark(G); p = spot(G); s.parts[p[0]].lines.splice(p[1] + 1, 0, t); G.at++; G.adding = false; }
  else { p = spot(G); if (s.parts[p[0]].lines[p[1]] === t) return true; mark(G); s.parts[p[0]].lines[p[1]] = t; } sameChorus(G, p[0]); changed(G); return true;
}
// A chorus is the same every time: when one is changed, the others that were the same change with it.
function sameChorus(G, pi) { var u = G.undo[G.undo.length - 1], s = song(G); if (!u || !s.parts[pi] || s.parts[pi].t !== "chorus" || u.s.parts.length !== s.parts.length) return; var was = u.s.parts[pi].lines.join("\n"), n = 0; u.s.parts.forEach(function (p, i) { if (i !== pi && p.t === "chorus" && p.lines.join("\n") === was) { s.parts[i].lines = s.parts[pi].lines.slice(); n++; } }); if (rows(s).length > SSL.MAXLINES) { s.parts = u.s.parts.map(function (p, i) { return i === pi ? s.parts[i] : clone(p); }); n = 0; } G.also = n; }
function removeLine(G) { var s = song(G), p = spot(G); if (rows(s).length < 2) { blip(G, "edge"); tell(G, "This is the last line. Change it, or make a new song."); return; } mark(G); var gone = s.parts[p[0]].lines.splice(p[1], 1)[0]; sameChorus(G, p[0]); s.parts = s.parts.filter(function (x) { return x.lines.length; });
  if (!s.parts.length) { G.songs[G.cur] = G.undo.pop().s; blip(G, "edge"); tell(G, "This is the last line. Change it, or make a new song."); return; } G.at = clamp(G.at, 0, rows(s).length - 1); changed(G); blip(G, "gone"); focus(G, "lines"); tell(G, "Took away: " + gone + "."); }
function moveLine(G, by) { var s = song(G), r = rows(s), a = spot(G), b = r[G.at + by]; if (!b) { blip(G, "edge"); return; } mark(G); var x = s.parts[a[0]].lines[a[1]]; s.parts[a[0]].lines[a[1]] = s.parts[b[0]].lines[b[1]]; s.parts[b[0]].lines[b[1]] = x; G.at += by; changed(G); focus(G, "lines"); }
// Two new lines from the book, in place of this line and its partner.
function otherWords(G) {
  var s = song(G), p = spot(G), part = s.parts[p[0]], have = []; s.parts.forEach(function (x) { have = have.concat(x.lines); }); var two = SSL.another(s.theme, part.t, have, newSeed()); if (!two) { blip(G, "edge"); tell(G, "I have no more lines like this for " + SSL.THEMES.filter(function (t) { return t.id === s.theme; })[0].name + "."); return; }
  var i = p[1], j = partner(part.lines, i); mark(G); if (j < 0) { part.lines[i] = two[0]; tell(G, "New line."); } else { part.lines[Math.min(i, j)] = two[0]; part.lines[Math.max(i, j)] = two[1]; } sameChorus(G, p[0]); changed(G); blip(G, "paste"); focus(G, "lines"); if (j >= 0) tell(G, "Two new lines: " + two[0] + ". " + two[1] + ".");
}
function partner(lines, i) { var order = [i % 2 ? -1 : 1, i % 2 ? 1 : -1, 2, -2]; for (var k = 0; k < 4; k++) { var j = i + order[k]; if (lines[j] !== undefined && lines[j] !== lines[i] && SSW.rhyme(lines[i], lines[j])) return j; } return -1; }
function openLine(G, adding) { G.adding = !!adding; G.idea = 0; G.draft = null; G.extra = null; go(G, "line"); }
// What this line should rhyme with: the line before it, or the one after.
function rhymeWith(G) { var s = song(G), p = spot(G), l = s.parts[p[0]].lines, i = p[1]; if (G.adding) return l[i]; return partner(l, i) >= 0 ? l[partner(l, i)] : i > 0 ? l[i - 1] : l[i + 1] || l[i]; }
function lineIdeas(G) { var s = song(G), have = []; s.parts.forEach(function (x) { have = have.concat(x.lines); }); return (G.extra || []).concat(SSL.ideas(s.theme, rhymeWith(G), have)); }
function writeIt(G, vals) {
  var W = G.want; ["name", "thing", "hook"].forEach(function (k) { if (vals[k] !== undefined) W[k] = SSL.clean(vals[k], { name: 30, thing: 40, hook: 60 }[k]); }); var x = SSL.write(Object.assign({ seed: newSeed() }, W)), old = song(G);
  var s = tidy({ title: x.title, theme: W.theme, parts: x.parts, M: { style: x.style, singer: old ? old.M.singer : "woman" } }, G.songs.length); if (!add(G, s)) return; blip(G, "done"); go(G, "lyrics"); focus(G, "lines"); tell(G, "Your lyrics are ready: " + s.title + ". Up and Down read them line by line. M goes on to the music.");
}
function takeText(G, vals, fresh) {
  var r = SSL.read(vals.words || ""); if (!r.parts.length) { blip(G, "edge"); tell(G, "Type or paste some words first."); return; } var t = String(vals.title || "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (fresh) { var ch = r.parts.filter(function (p) { return p.t === "chorus"; })[0] || r.parts[0]; if (!add(G, tidy({ title: t || ch.lines[0].replace(/[.,;!?]+$/, "").slice(0, 60), parts: r.parts, theme: G.want.theme }, G.songs.length))) return; } else { mark(G); var s = song(G); s.parts = r.parts; if (t) s.title = t; G.at = 0; changed(G); }
  go(G, "lyrics"); focus(G, "lines"); blip(G, "paste"); tell(G, "Your song has " + plural(r.parts.length, "part") + " and " + plural(rows(song(G)).length, "line") + "." + (r.cut ? " It was too long, so only the first " + SSL.MAXLINES + " lines are in it." : "") + " M goes on to the music.");
}
// ---- The AI helper. It is off until the person chooses one, and it is only asked when a button for it is pressed.
function ready(G) { return G.S.ai === "claude" ? !!G.plat.hasKey : G.S.ai === "local" && !!G.S.aiLocal; }
function whoAI(G) { return G.S.ai === "local" ? "the AI on this computer" : "Claude"; }
function question(G, kind) {
  var W = G.want, s = song(G); if (kind === "new") return W.idea ? { kind: kind, idea: W.idea, size: W.size, style: W.style } : null; if (!s) return null;
  if (kind === "change") return G.wish ? { kind: kind, text: SSL.text(s), wish: G.wish } : null; return { kind: kind, text: SSL.text(s), line: lineText(G), adding: G.adding, rhyme: rhymeWith(G) };
}
function askAI(G, kind) {
  if (G.S.ai === "off" && /^(check|pull)$/.test(kind)) return; var q = { kind: kind }; if (!/^(check|pull)$/.test(kind)) { if (!ready(G)) { go(G, "aiset"); tell(G, "First choose which AI helps you."); return; } q = question(G, kind); if (!q) { blip(G, "edge"); tell(G, "First say what you want, in the box."); return; } }
  if (G.playing) stop(G); var q2 = SSA.request(G.S.ai, G.S.ai === "local" ? G.S.aiLocal : G.S.aiModel, q); q2.id = ++G.asked; G.asking = { id: q2.id, kind: kind, from: G.page, n: 0 }; go(G, "asking");
  tell(G, kind === "check" ? "Checking." : kind === "pull" ? "Downloading. This can take a long time, and you hear when it is done." : cap(whoAI(G)) + " is writing.", true); out(G, { ai: q2 });
}
function gotAI(G, r) {
  var A = G.asking; if (!A || !r || r.id !== A.id) return; G.asking = null; go(G, A.from); var a = SSA.answer(G.S.ai, r); if (a.bad) { if (G.S.ai === "claude" && r.status === 401) { G.plat.hasKey = false; out(G, { key: "" }); go(G, "aiset"); } blip(G, "edge"); tell(G, a.bad, true); return; }
  if (A.kind === "pull") { G.S.aiLocal = SSA.LOCAL; askAI(G, "check"); return; }
  if (A.kind === "check") {
    if (G.S.ai !== "local") { blip(G, "done"); tell(G, "It works. Claude can help you now.", true); return; } G.models = SSA.models(a.json); if (G.models.indexOf(G.S.aiLocal) < 0) G.S.aiLocal = G.models[0] || ""; save(G); G.pv++;
    blip(G, G.S.aiLocal ? "done" : "edge"); tell(G, G.S.aiLocal ? "It works. The AI on this computer can help you now, with the model " + G.S.aiLocal + "." : "Ollama is running, but it has no writer yet. The button Download a writer gets one.", true); return;
  }
  if (A.kind === "line") { var l = SSA.lines(a.text); if (!l.length) { blip(G, "edge"); tell(G, "There were no lines in the answer. Try again.", true); return; } G.extra = l; G.idea = 0; G.pv++; blip(G, "done"); focus(G, "ideas"); tell(G, plural(l.length, "line") + " from the AI. Up and Down read them, and Enter puts one in the box."); return; }
  useAI(G, A.kind, a.text);
}
// Lyrics from an AI: sent by it, or pasted by the person.
function useAI(G, kind, text) {
  var x = SSA.song(text), n = x.parts.reduce(function (a, p) { return a + p.lines.length; }, 0), s = song(G); if (n < 4) { blip(G, "edge"); tell(G, String(text || "").trim() ? "I could not find a song in that answer. Try again, or say it in another way." : "Paste the answer in the box first.", true); return; }
  if (kind === "change" && s) { mark(G); s.parts = tidy(x, 0).parts; if (x.title) s.title = tidy(x, 0).title; G.at = 0; G.wish = ""; changed(G); }
  else { var ch = x.parts.filter(function (p) { return p.t === "chorus"; })[0] || x.parts[0], th = x.theme || G.want.theme, st = G.want.style !== "any" ? G.want.style : x.style || SSL.THEMES.filter(function (t) { return t.id === th; })[0].style; if (!add(G, tidy({ title: x.title || ch.lines[0].replace(/[.,;!?]+$/, ""), theme: th, parts: x.parts, M: { style: st, singer: s ? s.M.singer : "woman" } }, G.songs.length))) return; }
  go(G, "lyrics"); focus(G, "lines"); blip(G, "done"); tell(G, (kind === "change" ? "The lyrics are changed: " + song(G).title + ". Control Z brings the old ones back." : "Your lyrics are ready: " + song(G).title + ". M goes on to the music.") + (x.cut ? " It was too long, so only the first " + SSL.MAXLINES + " lines are in it." : "") + " Up and Down read them line by line.");
}
function ai(G, what, value, vals) {
  switch (what) {
  case "new": case "change": case "line": case "check": askAI(G, what); return;
  case "pull": if (G.S.ai === "local") askAI(G, "pull"); return;
  case "copy": case "copychange": { var k = what === "copy" ? "new" : "change", q = question(G, k); if (!q) { blip(G, "edge"); tell(G, "First say what you want, in the box."); return; } G.pasteFor = k; out(G, { clip: SSA.whole(q) }); blip(G, "copy"); go(G, "aipaste"); tell(G, "The request is copied. Paste it into any AI, copy its answer, and paste that in the box here."); return; }
  case "use": useAI(G, G.pasteFor || "new", vals.answer); return;
  case "keep": { var key = String(vals.key || "").trim(); if (!/^[\x21-\x7e]{20,300}$/.test(key)) { blip(G, "edge"); tell(G, "That is not a Claude key. It starts with s k, dash, ant, and is one long word."); return; } G.plat.hasKey = true; out(G, { key: key }); askAI(G, "check"); return; }
  case "forget": G.plat.hasKey = false; out(G, { key: "" }); G.pv++; tell(G, "The key is gone from this device."); return;
  case "lost": G.plat.hasKey = false; if (G.asking) { out(G, { unai: true }); go(G, G.asking.from); G.asking = null; } G.pv++; tell(G, "Sorry, the key could not be kept on this device.", true); return;
  }
}
// ---- What is on each page
var btn = function (label, act, key, main, desc) { return { t: "button", label: label, act: act, key: key || null, main: !!main, desc: desc || null }; };
var choose = function (label, act, value, options) { return { t: "choose", label: label, act: act, value: value, options: options }; };
var HELP = [
  ["What Song Shaker does", "It makes a whole song with you. First the lyrics, then the music. The app writes a tune for your words, and a singer and a band perform it. You can save the song as a sound file."],
  ["Lyrics, made for you", "Choose what the song is about. You can put in a name, a thing or a place, and the line that comes back in the chorus. Then press Write the lyrics."],
  ["An AI helper", "You can also ask an AI to write the lyrics, to change them, or to give you lines. Say in your own words what the song is about. There are three ways. One: copy the request, paste it into any AI you use, and paste the answer back. That needs nothing. Two: Claude, on the internet, with a key of your own. A key comes from platform.claude.com, and Claude costs money, usually a few cents for a song. Three, on a computer: the free program Ollama from ollama.com. It works without the internet and is slower and simpler. Choose on the page Set up the AI."],
  ["What an AI gets", "Nothing, until you press a button that asks it. Then it gets what you typed for it, and the lyrics it must change. Claude is made by the company Anthropic, which can keep requests for 30 days or more. Your key stays on your device. An AI can make mistakes, or write a line that is like a song that exists, so read the lyrics before you share them."],
  ["Your own lyrics", "Type or paste your words. Leave an empty line between the parts. You can write Verse, Chorus or Bridge on a line of its own over a part. A chorus that has the same words each time is found by itself."],
  ["Change the lyrics", "Up and Down go from line to line. Enter changes a line, and gives you words and whole lines that rhyme. N gives two other lines. A adds a line. Delete takes one away. Control with Up or Down moves a line. Control Z takes back a change. When you change a chorus, the other choruses change with it."],
  ["The music", "M goes to the music. Choose a style, who sings, the speed and the key, and press Make the song. T gives the same words another tune. Every tune has a number, so a tune you like stays with the song."],
  ["Sing it yourself", "Choose Nobody at Who sings. Then you get only the band, or the band with a flute that shows you the tune."],
  ["Play", "Space plays and stops. Comma goes back 10 seconds, and Period goes on 10 seconds. W says where the song is now."],
  ["Save", "W on the Save page makes a WAV sound file. MIDI is for other music programs, with the tune, the words and the band. The lyrics can be saved as text."],
  ["Help the singer", "The voices are made by the computer, and they say words the way a dictionary does. If a name or a word is sung wrong, write it the way it sounds. Lines of 6 to 12 syllables sing best."],
  ["Keys everywhere", "Escape goes back. F1 is help. F2 changes what speaks. F4 makes the music softer when something speaks. The letter at the start of a button presses that button."],
  ["Whose song is it", "The lines that Song Shaker gives you were written for this app, and the tunes are made new. You may use the songs you make in any way you like. For words from an AI, the rules of that AI count too."]
];
function view(G) {
  var s = song(G), v = { id: G.page, title: "", lines: [], items: [], back: G.page === "home" ? null : "page:home" }, I = v.items, back = function (to, label) { v.back = to || "page:home"; I.push(btn(label || "Back", v.back)); }, playBtn = function () { return btn(G.playing ? "P. Stop" : "P. Play the song", "play", "p", true); };
  if (G.page === "home") {
    v.title = NAME; v.lines = [s ? "Open now: " + s.title + ", " + plural(rows(s).length, "line") + "." : "Make a song in two steps: first the lyrics, then the music."];
    I.push(btn("1. Make lyrics for me", "page:make", "1", !s)); I.push(btn("2. Write or paste my own lyrics", "page:write", "2")); I.push(btn("3. Make lyrics with an AI helper", "page:ai", "3"));
    if (s) { I.push(btn("L. Read or change the lyrics", "page:lyrics", "l")); I.push(btn("M. Add the music", "page:music", "m", true)); I.push(btn(G.playing ? "P. Stop" : "P. Play the song", "play", "p")); I.push(btn("O. My songs, " + G.songs.length, "page:mine", "o")); I.push(btn("S. Save as a sound file, and more", "page:save", "s")); }
    I.push(btn("Settings", "page:settings")); I.push(btn("Set up the AI", "page:aiset")); I.push(btn("F1. Help", "page:help")); if (G.plat.canQuit) I.push(btn("Quit", "quit"));
  } else if (G.page === "make") {
    var W = G.want; v.title = "Make lyrics for me"; v.lines = ["Only the first choice is needed. The three boxes may stay empty."];
    I.push(choose("What is the song about", "w:theme", W.theme, SSL.THEMES.map(function (t) { return [t.id, t.name]; }))); I.push({ t: "entry", id: "name", label: "A name to put in the song", value: W.name, submit: "w:go" }); I.push({ t: "entry", id: "thing", label: "A thing or place, such as: the old blue truck", value: W.thing, submit: "w:go" }); I.push({ t: "entry", id: "hook", label: "The line that comes back in the chorus", value: W.hook, submit: "w:go", long: true });
    I.push(choose("How long", "w:size", W.size, SIZES)); I.push(btn("Write the lyrics", "w:go", null, true)); back();
  } else if (G.page === "ai") {
    v.title = "Make lyrics with an AI helper"; v.lines = [ready(G) ? "Say what the song is about, and " + whoAI(G) + " writes it." : "Say what the song is about. Then copy the request to any AI you use, or set up an AI in this app."];
    I.push({ t: "area", id: "idea", small: true, label: "What is the song about? Use your own words", value: G.want.idea }); I.push(choose("Style", "w:style", G.want.style, STYLES)); I.push(choose("How long", "w:size", G.want.size, SIZES));
    if (ready(G)) I.push(btn("Write the lyrics", "ai:new", null, true)); I.push(btn("Copy the request, for any AI", "ai:copy", null, !ready(G))); I.push(btn("Paste an answer", "page:aipaste")); I.push(btn("Set up the AI", "page:aiset")); back();
  } else if (G.page === "aichange") {
    v.title = "Ask an AI to change " + s.title; v.lines = ["You get the whole song back. Control Z brings the old lyrics back."]; I.push({ t: "area", id: "wish", small: true, label: "What must be different? Such as: make verse 2 happier", value: G.wish });
    if (ready(G)) I.push(btn("Change the lyrics", "ai:change", null, true)); I.push(btn("Copy the request, for any AI", "ai:copychange", null, !ready(G))); I.push(btn("Set up the AI", "page:aiset")); back("page:lyrics", "Back to the lyrics");
  } else if (G.page === "aipaste") {
    v.title = "Paste the answer of the AI"; v.lines = ["Paste the whole answer. Song Shaker finds the song in it."]; I.push({ t: "area", id: "answer", label: "The answer", value: "" }); I.push(btn("Use this song", "ai:use", null, true)); if (G.pasteFor === "change" && s) back("page:aichange"); else back("page:ai");
  } else if (G.page === "aiset") {
    var C = G.S.ai === "claude", O = G.S.ai === "local"; v.title = "Set up the AI"; v.lines = ["You can always copy a request to any AI. Here you choose one that this app asks by itself."];
    I.push(choose("Which AI", "set:ai", G.S.ai, [["off", "None"], ["claude", "Claude, on the internet, with your own key"]].concat(G.plat.local ? [["local", "Ollama, free, on this computer"]] : [])));
    if (C) { if (G.plat.hasKey) { I.push(choose("Model", "set:aiModel", G.S.aiModel, SSA.MODELS)); I.push(btn("Check that it works", "ai:check", null, true)); I.push(btn("Forget my key", "ai:forget")); } else { I.push({ t: "entry", id: "key", label: "Your Claude key", value: "", secret: true, long: true, submit: "ai:keep" }); I.push(btn("Keep this key, and check it", "ai:keep", null, true)); } I.push({ t: "text", text: "You make a key at platform.claude.com, with an account that has some credit. It is not the same as a Claude subscription. A song usually costs a few cents. What you ask is sent to Anthropic, the maker of Claude." }); }
    if (O) { if (G.models.length) I.push(choose("Model", "set:aiLocal", G.S.aiLocal, G.models.map(function (m) { return [m, m]; }))); I.push(btn("Check that it works", "ai:check", null, true)); if (!G.models.length) I.push(btn("Download a writer, about 2 gigabytes", "ai:pull")); I.push({ t: "text", text: "First install Ollama from ollama.com and start it. Then nothing leaves this computer. A song can take some minutes, and it is simpler than one from Claude." }); }
    back();
  } else if (G.page === "asking") {
    var A = G.asking; v.title = A.kind === "check" ? "Checking the AI" : A.kind === "pull" ? "Downloading" : "The AI is writing"; v.lines = ["You hear it when it is done."]; v.back = "stopai"; I.push(btn("Stop", "stopai", null, true));
  } else if (G.page === "write") {
    v.title = "Write or paste my own lyrics"; v.lines = ["One line of the song on each line. An empty line between the parts."]; I.push({ t: "entry", id: "title", label: "Name of the song. It may stay empty", value: "" }); I.push({ t: "area", id: "words", label: "The words", value: "" }); I.push(btn("Use these words", "t:new", null, true)); back();
  } else if (G.page === "all") {
    v.title = "Change all the words"; v.lines = ["The names of the parts are in square brackets, such as [Verse], [Chorus] and [Bridge]."]; I.push({ t: "entry", id: "title", label: "Name of the song", value: s.title }); I.push({ t: "area", id: "words", label: "The words", value: SSL.text(s).split("\n").slice(2).join("\n").trim() }); I.push(btn("Keep these words", "t:keep", null, true)); back("page:lyrics", "Back without changes");
  } else if (G.page === "lyrics") {
    var nm = SSL.names(s.parts), rr = rows(s); G.at = clamp(G.at, 0, rr.length - 1); v.title = "Lyrics: " + s.title; v.lines = ["Up and Down go from line to line. Enter changes a line."];
    I.push({ t: "zone", id: "lines", label: "Lyrics", list: true, wrap: 1, cur: G.at, cells: rr.map(function (r) { var l = s.parts[r[0]].lines; return { label: (r[1] === 0 ? nm[r[0]] + ". " : "") + l[r[1]], text: l[r[1]], sub: r[1] === 0 ? nm[r[0]] : "" }; }) });
    I.push({ t: "row", label: "This line", items: [btn("Change it", "l:edit"), btn("Two other lines", "l:other"), btn("Add a line below", "l:add"), btn("Move up", "l:up"), btn("Move down", "l:down"), btn("Take it away", "l:remove")] });
    I.push(btn("M. Add the music", "page:music", "m", true)); I.push(btn("R. Read all the lyrics to me", "l:read", "r")); I.push(btn("E. Change all the words at once, and the name", "page:all", "e")); I.push(btn("G. Other lyrics about " + SSL.THEMES.filter(function (t) { return t.id === s.theme; })[0].name.toLowerCase(), "l:again", "g")); I.push(btn("H. Ask an AI to change the lyrics", "page:aichange", "h")); I.push(btn("C. Copy the lyrics", "l:copy", "c")); I.push(btn("Undo", "undo")); back();
  } else if (G.page === "line") {
    var p = spot(G), text = lineText(G), w = SSW.lastWord(rhymeWith(G)), rl = w ? SSW.rhymes(w, 24) : [], id = lineIdeas(G); v.title = G.adding ? "A new line" : "Change this line"; v.lines = [(G.adding ? "It comes after: " + text : "Now it is: " + text) + ". " + SSL.names(s.parts)[p[0]] + "."];
    I.push({ t: "entry", id: "line", label: G.adding ? "The new line" : "The line", value: G.draft !== null ? G.draft : G.adding ? "" : text, long: true, submit: "l:keep" }); I.push(btn("Keep it", "l:keep", null, true)); I.push(btn("Hear it sung", "l:hear")); if (ready(G)) I.push(btn("Ask the AI for lines", "ai:line"));
    if (rl.length) I.push({ t: "text", text: "Words that rhyme with " + w + ": " + rl.join(", ") + "." }); if (id.length) { I.push({ t: "zone", id: "ideas", label: "Lines that rhyme. Enter puts one in the box", list: true, wrap: 1, cur: G.idea = clamp(G.idea, 0, id.length - 1), cells: id.map(function (l) { return { label: l, text: l, sub: "" }; }) }); }
    if (!G.adding) I.push(choose("This part of the song is", "l:kind", s.parts[p[0]].t, Object.keys(SSL.PARTS).map(function (k) { return [k, SSL.PARTS[k]]; }))); back("l:leave");
  } else if (G.page === "music") {
    var M = s.M, st = SST.BY[M.style]; v.title = "Music for " + s.title; v.lines = ["Choose how it sounds, and press Make the song."];
    I.push(choose("Style", "m:style", M.style, SST.STYLES.map(function (x) { return [x.id, x.name]; }))); I.push(choose("Who sings", "m:singer", M.singer, SINGERS)); I.push({ t: "check", label: "More voices in the chorus", act: "m:harmony", value: M.harmony });
    I.push(choose("Speed, in beats a minute", "m:tempo", M.tempo, [[0, "As the style wants it, " + st.tempo]].concat([50, 60, 66, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 170, 180, M.tempo].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(function (a, b) { return a - b; }).map(function (n) { return [n, String(n)]; }))));
    I.push(choose("Key", "m:key", M.key, [[-1, "The best one for the singer"]].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (n) { return [n, cap(CST.sayNote(n, "key")) + " " + st.mode]; })))); I.push(choose("How loud the band is", "m:band", M.band, [[40, "Soft"], [60, "A little softer"], [80, "Normal"], [100, "Louder"], [120, "Loud"]].concat([40, 60, 80, 100, 120].indexOf(M.band) < 0 ? [[M.band, String(M.band)]] : [])));
    I.push(btn(G.playing ? "P. Stop" : isReady(G) ? "P. Play the song" : "P. Make the song", "play", "p", true)); I.push(btn("T. Another tune", "m:tune", "t", false, "The same words and style with a new tune")); I.push(btn("L. Back to the lyrics", "page:lyrics", "l")); back();
  } else if (G.page === "making") {
    v.title = "Making your song"; v.lines = [G.making.pct + " percent done."]; v.back = "stopmaking"; I.push(btn("Stop", "stopmaking", null, true));
  } else if (G.page === "song") {
    var P = G.plan; v.title = s.title; v.lines = [SST.BY[P.style].name + ", " + CST.sayNote(P.key, "key") + " " + P.mode + ", " + time(P.secs) + ". Space plays and stops."]; G.part = clamp(G.part, 0, P.parts.length - 1);
    I.push(playBtn()); I.push({ t: "row", label: "Go to", items: [btn("From the start", "go:start"), btn("Back 10 seconds", "go:back"), btn("On 10 seconds", "go:on")] });
    I.push({ t: "zone", id: "parts", label: "Parts of the song. Enter plays from there", list: true, wrap: 1, cur: G.part, cells: P.parts.map(function (x) { var f = x.part === undefined ? null : s.parts[x.part].lines[0]; return { label: x.name + (f ? ". " + f : ""), text: x.name, sub: f || "" }; }) });
    I.push(btn("T. Another tune", "m:tune", "t")); I.push(btn("M. Change the style or the singer", "page:music", "m")); I.push(btn("L. Change the lyrics", "page:lyrics", "l")); I.push(btn("S. Save the song", "page:save", "s")); back();
  } else if (G.page === "save") {
    v.title = "Save " + s.title; v.lines = [G.plat.saveTo || "You choose where the file goes."]; if (G.saved) v.lines.push(G.saved);
    I.push(btn("W. Save the song as sound, a WAV file", "x:wav", "w", true)); I.push(btn("I. Save as MIDI, for music programs", "x:mid", "i")); I.push(btn("T. Save the lyrics as text", "x:txt", "t")); back(isReady(G) ? "page:song" : "page:home");
  } else if (G.page === "mine") {
    v.title = "My songs"; v.lines = [plural(G.songs.length, "song") + ". Up and Down to choose. Enter opens it."]; G.mine = clamp(G.mine, 0, Math.max(0, G.songs.length - 1)); var m = G.songs[G.mine];
    if (m) { I.push({ t: "zone", id: "mine", label: "My songs", list: true, wrap: 1, cur: G.mine, cells: G.songs.map(function (x, i) { return { label: x.title + (i === G.cur ? ", open now" : "") + ". " + SST.BY[x.M.style].name + ", " + plural(rows(x).length, "line"), text: x.title, sub: SST.BY[x.M.style].name, sel: i === G.cur }; }) }); I.push(btn("Open it", "o:open", null, true)); I.push(btn("D. Make a second one like it", "o:double", "d")); I.push(btn(G.sure === G.mine ? "Yes, delete " + m.title : "Delete it", "o:delete")); } if (G.gone) I.push(btn("Bring back " + G.gone.s.title, "o:back")); back();
  } else if (G.page === "settings") {
    var S = G.S; v.title = "Settings"; I.push(choose("What speaks", "set:talk", S.talk, [["auto", "Choose by itself"], ["reader", "My screen reader"], ["voice", G.plat.name === "android" ? "The phone's own voice" : "The computer's own voice"], ["off", "Nothing"]])); I.push(choose("How fast the voice is", "set:rate", S.rate, [[0.7, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.7, "Very fast"]])); I.push(choose("How loud", "set:volume", S.volume, [20, 40, 60, 80, 100].map(function (n) { return [n, String(n)]; })));
    [["duck", "F4. Make the music softer when something speaks"], ["ui", "Short sounds"], ["large", "Large text"], ["contrast", "High contrast"]].forEach(function (x) { I.push({ t: "check", label: x[1], act: "set:" + x[0], value: S[x[0]] }); }); back();
  } else if (G.page === "help") { v.title = "Help"; HELP.forEach(function (h) { I.push({ t: "text", text: h[0] + ". " + h[1] }); }); I.push({ t: "text", text: NAME + " " + VERSION + ". Developers: Carol and Josh (jhdrummer3). Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software, GNU AGPL version 3 or later. It only uses the internet when you ask Claude for help, and it makes all its own sounds. How words sound comes from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University." }); back(); }
  return v;
}
// ---- Buttons and lists
var NEEDS = { aichange: 1, lyrics: 1, all: 1, music: 1, save: 1, song: 1, line: 1 }, ZONE = { lyrics: "lines", song: "parts", mine: "mine" };
function act0(G, a, value, vals) {
  var p = a.split(":"), num = parseFloat(value), s = song(G); vals = vals || {}; if (a !== "o:delete") G.sure = null; if (vals.line !== undefined && G.page === "line") G.draft = vals.line;
  // Choosing something on the first page must not empty the boxes.
  if (G.page === "make") ["name", "thing", "hook"].forEach(function (k) { if (vals[k] !== undefined) G.want[k] = SSL.clean(vals[k], { name: 30, thing: 40, hook: 60 }[k]); });
  if (G.page === "ai" && vals.idea !== undefined) G.want.idea = longText(vals.idea); if (G.page === "aichange" && vals.wish !== undefined) G.wish = longText(vals.wish);
  if (G.asking && !/^(ai:got|ai:still|ai:lost|stopai|quit)$/.test(a)) return;
  if (G.making && !/^(progress|made|stopmaking|quit)$/.test(p[0])) return;
  switch (p[0]) {
  case "page": if (NEEDS[p[1]] && !s) { tell(G, "There is no song yet. Make some lyrics first."); return; } if (p[1] === "song" && !isReady(G)) p[1] = "music"; if (G.playing && /^(make|write|mine|all|ai|aichange)$/.test(p[1])) stop(G); G.saved = null; if (p[1] === "mine") G.mine = Math.max(0, G.cur); if (p[1] === "aipaste") G.pasteFor = "new"; go(G, p[1]); if (ZONE[p[1]] && p[1] !== "song" && G.songs.length) focus(G, ZONE[p[1]]); return;
  case "play": toggle(G); return;
  case "go": if (p[1] === "start") need(G, ["play", 0]); else skip(G, p[1] === "back" ? -10 : 10); if (G.page !== "making") G.pv++; return;
  case "progress": if (G.making) { G.making.pct = num; G.pv++; } return;
  case "made": { var K = G.making; if (!K) return; G.making = null; if (!value) { go(G, K.from); tell(G, "Sorry, the song could not be made.", true); return; } G.ready = K.stamp; G.part = 0; if (K.then[0] === "play") { go(G, "song"); then_(G, K.then); } else { go(G, "save"); then_(G, K.then); } return; }
  case "stopmaking": { if (!G.making) return; var from = G.making.from; G.making = null; out(G, { unmake: true }); go(G, from); tell(G, "Stopped."); return; }
  case "ended": if (G.playing) { G.playing = false; G.pos = 0; G.pv++; } return;
  case "ai": if (p[1] === "got") gotAI(G, value); else if (p[1] === "still") { if (G.asking) tell(G, "Still " + (G.asking.kind === "pull" ? "downloading." : G.asking.kind === "check" ? "checking." : "writing.")); } else ai(G, p[1], value, vals); return;
  case "stopai": if (G.asking) { var f = G.asking.from; G.asking = null; out(G, { unai: true }); go(G, f); tell(G, "Stopped."); } return;
  case "undo": undo(G, "undo", "redo", "undo"); return; case "quit": out(G, { quit: true }); return;
  case "w": if (p[1] === "go") writeIt(G, vals); else { G.want[p[1]] = value; save(G); G.pv++; } return;
  case "t": takeText(G, vals, p[1] === "new"); return;
  case "cell": cell(G, p[1], num); return;
  case "l": lyric(G, p[1], value, vals); return;
  case "m": { mark(G); var k = p[1]; if (k === "tune") { s.M.seed = newSeed(); changed(G); need(G, ["play", 0]); return; } s.M[k] = k === "harmony" ? !!value : k === "style" || k === "singer" ? value : num; if (k === "style") s.M.tempo = 0; s.M = music(s.M); changed(G); return; }
  case "x": if (p[1] === "wav") need(G, ["save", "wav"]); else saveNow(G, p[1]); return;
  case "saved": G.saved = value; G.pv++; tell(G, value, true); return;
  case "o": { var i = G.mine, m = G.songs[i];
    if (p[1] === "back") { if (!G.gone) return; G.songs.splice(G.gone.i, 0, G.gone.s); G.cur = G.mine = G.gone.i; G.gone = null; G.undo = []; G.redo = []; save(G); G.pv++; focus(G, "mine"); return; } if (!m) return;
    if (p[1] === "open") { stop(G); G.cur = i; G.at = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); go(G, "lyrics"); focus(G, "lines"); tell(G, m.title + " is open."); } else if (p[1] === "double") { if (add(G, clone(m))) { G.mine = G.cur; G.pv++; focus(G, "mine"); } }
    else if (p[1] === "delete") { if (G.sure !== i) { G.sure = i; G.pv++; tell(G, "Press the button again to delete " + m.title + "."); return; } G.sure = null; stop(G); G.songs.splice(i, 1); G.gone = { s: m, i: i }; G.cur = clamp(G.cur > i ? G.cur - 1 : G.cur, G.songs.length ? 0 : -1, G.songs.length - 1); G.undo = []; G.redo = []; G.at = 0; save(G); G.pv++; blip(G, "gone"); if (G.songs.length) focus(G, "mine"); tell(G, "Deleted " + m.title + ". The button Bring back undoes it."); } return; }
  case "set": { var q = p[1]; if (!(q in DEFAULTS)) return; if (q === "aiModel") value = one(SSA.MODELS, value, DEFAULTS.aiModel); if (q === "ai" && !(value === "claude" || value === "local" && G.plat.local)) value = "off"; G.S[q] = typeof DEFAULTS[q] === "number" ? num : typeof DEFAULTS[q] === "boolean" ? !!value : value; save(G); G.pv++; if (q === "volume") out(G, { volume: true }); return; }
  }
}
function lyric(G, what, value, vals) {
  var s = song(G); if (!s) return;
  switch (what) {
  case "edit": case "add": if (G.playing) stop(G); openLine(G, what === "add"); return; case "other": otherWords(G); return; case "remove": removeLine(G); return; case "up": moveLine(G, -1); return; case "down": moveLine(G, 1); return;
  case "read": tell(G, SSL.text(s).replace(/\n+\[([^\]]+)\]\n/g, ". $1. ").replace(/\n+/g, ", "), true); return;
  case "copy": out(G, { clip: SSL.text(s) }); blip(G, "copy"); tell(G, "The lyrics are copied."); return;
  case "again": { mark(G); var x = SSL.write(Object.assign({}, G.want, { theme: s.theme, seed: newSeed() })); s.parts = tidy(x, 0).parts; s.title = x.title; G.at = 0; changed(G); blip(G, "done"); focus(G, "lines"); tell(G, "New lyrics: " + x.title + ". Undo brings the old ones back."); return; }
  case "keep": G.also = 0; if (setLine(G, vals.line)) { G.draft = null; G.adding = false; go(G, "lyrics"); focus(G, "lines"); blip(G, "paste"); if (G.also) tell(G, "Kept, in every chorus."); } return;
  case "leave": G.adding = false; G.draft = null; go(G, "lyrics"); focus(G, "lines"); return;
  case "hear": { var t = String(vals.line || "").slice(0, 160); if (!SSW.split(t).length) { tell(G, "Type some words first."); return; } if (G.playing) stop(G); var M = clone(s.M); if (!SSV.BY[M.singer]) M.singer = "woman"; M.harmony = false; var P = SST.compose({ title: "", parts: [{ t: s.parts[spot(G)[0]].t, lines: [t] }] }, M), from = P.parts[1].at - 1; P.ev = P.ev.filter(function (e) { return e.p === "chord" && e.t >= from; }); [P.ev, P.lines].forEach(function (l) { l.forEach(function (e) { e.t -= from; }); }); P.voc.forEach(function (v) { v.notes.forEach(function (n) { n.t -= from; }); }); P.secs -= from * 60 / P.tempo; P.mix.band = 40; out(G, { once: P }); return; }
  case "kind": { var pi = spot(G)[0]; if (!SSL.PARTS[value] || s.parts[pi].t === value) return; mark(G); s.parts[pi].t = value; changed(G); return; }
  }
}
// A line was clicked or touched.
function cell(G, zone, i) {
  if (zone === "lines") { var same = G.at === i; G.at = i; focus(G, "lines"); if (same) { lyric(G, "edit"); G.focus = null; } } else if (zone === "ideas") { G.idea = i; G.draft = lineIdeas(G)[i]; G.pv++; focus(G, "ideas"); tell(G, "It is in the box. Press Keep it, or change it first."); }
  else if (zone === "parts") { G.part = i; focus(G, "parts"); need(G, ["play", Math.max(0, SST.secOf(G.plan, G.plan.parts[i].at) - 0.6)]); } else if (zone === "mine") { G.mine = i; focus(G, "mine"); G.pv++; }
}
// ---- Keys. zone: which list the person is in, or null. Gives back null when the key does nothing here.
function zoneKey(G, zone, k) {
  var get = { lines: ["at", function () { return rows(song(G)).length; }], ideas: ["idea", function () { return lineIdeas(G).length; }], parts: ["part", function () { return G.plan.parts.length; }], mine: ["mine", function () { return G.songs.length; }] }[zone]; if (!get) return false;
  var n = get[1](), i = G[get[0]], t = { up: i - 1, left: i - 1, down: i + 1, right: i + 1, home: 0, end: n - 1, pageup: Math.max(0, i - 8), pagedown: Math.min(n - 1, i + 8) }[k];
  if (t !== undefined) { focus(G, zone); if (t < 0 || t >= n) { blip(G, "edge"); return true; } G[get[0]] = t; if (zone === "mine") { G.sure = null; G.pv++; } return true; }
  if (k === "enter") { if (zone === "lines") lyric(G, "edit"); else if (zone === "mine") act0(G, "o:open"); else cell(G, zone, i); return true; }
  if (zone === "lines") { var a = { "ctrl+up": "up", "ctrl+down": "down", "delete": "remove", n: "other", a: "add" }[k]; if (a) { lyric(G, a); return true; } }
  if (zone === "mine" && k === "delete") { act0(G, "o:delete"); return true; } return false;
}
function key0(G, k, zone) {
  var v = view(G), S = G.S; if (zone && !v.items.some(function (i) { return i.t === "zone" && i.id === zone; })) zone = null;
  if (G.asking) { if (k === "escape") { act0(G, "stopai"); return true; } return false; }
  if (G.making) { if (k === "escape") { act0(G, "stopmaking"); return true; } return false; }
  if (zone && zoneKey(G, zone, k)) return true;
  if (k === "escape") { if (v.back) act0(G, v.back); else if (G.playing) { stop(G); G.pv++; } else return false; return true; }
  if (k === "f1") { act0(G, "page:help"); return true; }
  if (k === "f2") { var o = ["auto", "reader", "voice", "off"]; S.talk = o[(o.indexOf(S.talk) + 1) % 4]; save(G); G.pv++; out(G, { say: { auto: "What speaks: chosen by itself.", reader: "Your screen reader speaks.", voice: "The computer's own voice speaks.", off: "Nothing speaks." }[S.talk], force: true }); return true; }
  if (k === "f4") { S.duck = !S.duck; save(G); G.pv++; tell(G, "Softer music when something speaks: " + (S.duck ? "on." : "off.")); return true; }
  if (k === "ctrl+z") { undo(G, "undo", "redo", "undo"); return true; } if (k === "ctrl+y" || k === "ctrl+shift+z") { undo(G, "redo", "undo", "do again"); return true; }
  if (k === "ctrl+c" && G.page === "lyrics") { lyric(G, "copy"); return true; }
  for (var i = 0; i < v.items.length; i++) if (v.items[i].key === k) { act0(G, v.items[i].act); return true; }
  if (k === "space" || (k === "p" && song(G))) { toggle(G); return true; } if (k === "," || k === ".") { skip(G, k === "," ? -10 : 10); return true; } if (k === "w") { tell(G, where(G)); return true; }
  return false;
}
function run(G, f) { G.ev = []; var r = f(), ev = G.ev; G.ev = []; return r === false ? null : ev; }
function start(G) { return run(G, function () { if (G.first) tell(G, "Welcome to Song Shaker. First you make the lyrics, and then the app adds the music and sings your song. The first button makes lyrics for you. F1 is help."); }); }
function act(G, a, value, vals) { return run(G, function () { act0(G, a, value, vals); }) || []; }
function key(G, k, zone) { return run(G, function () { return key0(G, k, zone); }); }
// The window asks which list must be focused, once.
function takeFocus(G) { var f = G.focus; G.focus = null; return f; }
function zoneCur(G, id) { return { lines: G.at, ideas: G.idea, parts: G.part, mine: G.mine }[id] || 0; }
// Tab or a screen reader went to another line by itself: follow it.
function landed(G, zone, i) { var f = { lines: "at", ideas: "idea", parts: "part", mine: "mine" }[zone]; if (f && i >= 0) G[f] = i; }
// Which line of the list is heard now, or -1.
function nowAt(G, zone, sec) { if (!G.playing || !G.plan || !isReady(G)) return -1; if (zone === "parts") return SST.partAt(G.plan, sec); if (zone !== "lines") return -1; var l = SST.lineAt(G.plan, sec); return l ? rows(song(G)).findIndex(function (r) { return r[0] === l.part && r[1] === l.line; }) : -1; }
return { VERSION: VERSION, NAME: NAME, newApp: newApp, start: start, view: view, act: act, key: key, takeFocus: takeFocus, zoneCur: zoneCur, landed: landed, nowAt: nowAt, song: song, rows: rows, isReady: isReady };
})();
if (typeof module !== "undefined") module.exports = SS;
