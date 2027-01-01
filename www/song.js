// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Sparkler: the app itself. It says what is on every page and what every key does, and gives back what
// must be played, made or said. The windows for Linux, Windows, Android and the web only show it.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SS = (function () {
"use strict";
var VERSION = "2.2.0", NAME = "Melody Sparkler", PAGE = 50;
var clone = function (x) { return JSON.parse(JSON.stringify(x)); }, clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); }, plural = function (n, w) { return n + " " + w + (n === 1 ? "" : "s"); }, cap = function (s) { return s ? s[0].toUpperCase() + s.slice(1) : s; };
var DEFAULTS = { talk: "auto", rate: 1, duck: true, volume: 80, large: false, contrast: false, ui: true, sayLines: true, guide: "voice", keep: true, ai: "off", aiModel: SSA.MODELS[0][0], aiLocal: "" };
var SINGERS = SSV.SINGERS.map(function (s) { return [s.id, s.name]; }).concat(SST.MORE.map(function (s) { return [s.id, s.name]; }), SST.NOBODY), SIZES = [["short", "Short: two verses, two choruses"], ["normal", "Normal: with a bridge"], ["long", "Long"]];
var STYLES = [["any", "Let the AI choose"]].concat(SSG.LIST.map(function (x) { return [x.id, x.name]; })), longText = function (t) { return String(t || "").replace(/\s+/g, " ").trim().slice(0, 1500); };
var one = function (list, v, d) { return list.some(function (x) { return (x.id || x[0]) === v; }) ? v : d; }, obj = function (x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
var newSeed = function () { return 1 + Math.floor(Math.random() * 999999); };
// A genre that was typed. It must have a letter or a number in it.
function genreName(t) { t = SSL.clean(t, 40); return SSG.plain(t) ? t : ""; }
function music(x, style) { x = obj(x); var g = genreName(x.genre), st = g ? SSG.find(g).base : one(SST.STYLES, x.style, one(SST.STYLES, style, "pop")), t = Math.round(x.tempo); return { style: st, genre: g, singer: one(SINGERS, x.singer, "woman"), key: x.key >= 0 && x.key <= 11 ? Math.round(x.key) : -1, tempo: t >= 50 && t <= 180 ? t : 0, seed: clamp(Math.round(x.seed) || newSeed(), 1, 999999), harmony: x.harmony !== false, band: x.band >= 0 && x.band <= 120 ? Math.round(x.band) : 80, mid: one(HIGH, x.mid, 56), shift: Math.abs(x.shift) <= 400 ? Math.round(x.shift / 40) * 40 : 0, tune: x.tune === true }; }
var HIGH = [[50, "Low, like most men"], [56, "In the middle"], [62, "High, like most women and children"]], GUIDES = [["voice", "A singer of the app, softly"], ["flute", "A flute that plays the tune"], ["none", "Only the band"]], RID = /^v[0-9a-z]{4,24}$/, newId = function () { return "v" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); };
// Your recordings of a song: take, your singing of the whole song; read, a recording for every line. Only their names are here.
function voice(x) { x = obj(x); var t = obj(x.take), rd = obj(x.read), o = { take: RID.test(t.id) && t.at >= -5 && t.at <= 30 ? { id: t.id, at: +t.at, fit: String(t.fit || "") } : null, read: {} }; Object.keys(rd).slice(0, 300).forEach(function (k) { var v = rd[k]; if (Array.isArray(v) && RID.test(v[0])) o.read[k.slice(0, 200)] = [v[0], v[1] >= 30 && v[1] <= 90 ? +v[1] : 0]; }); return o; }
// Whatever is in the saved file, a song that comes out of here can be shown and sung.
function tidy(x, i) {
  x = obj(x); var total = 0, parts = (Array.isArray(x.parts) ? x.parts : []).map(function (p) { p = obj(p); return { t: SSL.PARTS[p.t] ? p.t : "verse", lines: (Array.isArray(p.lines) ? p.lines : []).map(function (l) { return String(l === null || l === undefined ? "" : l).replace(/\s+/g, " ").trim().slice(0, 160); }).filter(function (l) { return SSW.split(l).length && ++total <= SSL.MAXLINES; }) }; }).filter(function (p) { return p.lines.length; });
  return { title: String(x.title || "").replace(/\s+/g, " ").trim().slice(0, 60) || "Song " + (i + 1), theme: one(SSL.THEMES, x.theme, "love"), parts: parts, M: music(x.M), voice: voice(x.voice) };
}
// ---- People. Everyone who signs in has a place of their own for songs, tracks, recordings and settings. The first account
// takes over the place where the songs were before there were accounts, so nothing has to move. who: signed in when the app starts.
var PLACE = /^(p[0-9a-z]{4,24})?$/, ROUNDS = 60000, DEVICE = ["talk", "rate", "duck", "volume", "large", "contrast", "ui"], small = function (t, n) { return String(t === null || t === undefined ? "" : t).replace(/\s+/g, " ").trim().slice(0, n); };
function people(x) {
  x = obj(x); var ids = {}, places = {}, l = (Array.isArray(x.list) ? x.list : []).map(function (p) { p = obj(p); return { id: String(p.id || ""), name: small(p.name, 40), slot: String(p.slot || ""), salt: String(p.salt || ""), hash: String(p.hash || ""), n: p.n >= 1 && p.n <= 1e6 ? Math.round(p.n) : ROUNDS, hint: small(p.hint, 100) }; }).filter(function (p) { if (!p.id || !PLACE.test(p.id) || !PLACE.test(p.slot) || !p.name || ids[p.id] || places["/" + p.slot]) return false; return ids[p.id] = places["/" + p.slot] = true; });
  return { app: "song-spark", v: 1, who: ids[x.who] ? x.who : "", free: PLACE.test(String(x.free || "")) ? String(x.free || "") : "", list: l, S: obj(x.S) };
}
// The place that must be opened when the app starts, or null: then somebody must sign in first.
function slotOf(x) { x = people(x); if (!x.list.length) return x.free; var p = x.list.filter(function (q) { return q.id === x.who; })[0]; return p ? p.slot : null; }
function person(G) { return G.people.list.filter(function (p) { return p.id === G.person; })[0] || null; }
function right(p, text) { return !p.hash || !!text && STR.hash(text, p.salt, p.n) === p.hash; }
function lock(p, text) { p.salt = newId() + newId(); p.n = ROUNDS; p.hash = text ? STR.hash(text, p.salt, ROUNDS) : ""; }
// ---- Finished songs. The sound has a file of its own; here is what it is, and the song as it was.
var TID = /^t[0-9a-z]{4,24}$/, SOUND = 1;   // SOUND goes up when a new version of the app makes other music of the same song
function track(x) { x = obj(x); var g = tidy(x.song, 0); return TID.test(x.id) && x.secs > 0 && x.secs < 3600 && g.parts.length ? { id: x.id, title: small(x.title, 80) || g.title, about: small(x.about, 120), secs: +x.secs, size: x.size > 0 ? Math.round(x.size) : 0, key: String(x.key || "").slice(0, 40), song: Object.assign(g, { voice: voice(null) }) } : null; }
function trackKey(s) { return SOUND + "-" + sum(JSON.stringify([s.parts, s.M, s.voice])); }
function trackOf(G, s) { var k = trackKey(s); return G.tracks.filter(function (t) { return t.key === k; })[0] || null; }
var PLACES = { lyrics: ["lyrics", "the lyrics of "], line: ["lyrics", "the lyrics of "], music: ["music", "the music of "], song: ["music", "the music of "], save: ["music", "the music of "], sing: ["sing", "singing "], read: ["read", "reading "], tracks: ["tracks", "My tracks"] };
function newApp(stored, plat, who, id) {
  who = people(who); var gate = who.list.length > 0 && !id && !who.who; if (gate) stored = { S: who.S };
  var st = obj(stored), S = Object.assign({}, DEFAULTS), saved = obj(st.S), w = obj(st.want); for (var k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) S[k] = saved[k];
  S.aiModel = one(SSA.MODELS, S.aiModel, DEFAULTS.aiModel); if (!plat || !(S.ai === "claude" || S.ai === "local" && plat.local)) S.ai = "off";
  var songs = (Array.isArray(st.songs) ? st.songs : []).map(tidy).filter(function (s) { return s.parts.length; });
  // A voice that this device does not have.
  songs.forEach(function (x) { if (!canSing(plat, x.M.singer)) x.M.singer = SST.who(x.M.singer).back; });
  var G = { plat: plat || {}, S: S, first: !stored, songs: songs, cur: songs.length ? clamp(Math.round(st.cur) || 0, 0, songs.length - 1) : -1, want: { theme: one(SSL.THEMES, w.theme, "love"), size: one(SIZES, w.size, "normal"), name: SSL.clean(w.name, 30), thing: SSL.clean(w.thing, 40), hook: SSL.clean(w.hook, 60), idea: longText(w.idea), style: one(STYLES, w.style, "any"), genre: genreName(w.genre) }, page: "home", pv: 1, at: 0, part: 0, idea: 0, mine: 0, undo: [], redo: [], ev: [], playing: false, pos: 0, ready: null, plan: null, making: null, asking: null, rec: null, readAt: 0, find: "", asked: 0, wish: "", extra: null, models: S.aiLocal ? [S.aiLocal] : [], dirty: true,
    people: who, person: who.list.length ? id || who.who : "", gate: gate, pick: who.list.length ? who.list[0].id : "", stay: true, wrong: 0, entering: null, tracks: (Array.isArray(st.tracks) ? st.tracks : []).map(track).filter(Boolean), track: 0, trk: null, opening: null, keeping: {}, place: null, resume: null };
  var pl = obj(st.place); if (Object.prototype.hasOwnProperty.call(PLACES, pl.page) && (pl.page === "tracks" ? G.tracks.length : songs.length)) G.resume = G.place = { page: PLACES[pl.page][0], at: Math.max(0, Math.round(pl.at) || 0) };
  if (gate) { G.page = "signin"; G.dirty = false; } else save(G); return G;
}
function canSing(plat, id) { var w = SST.who(id), p = plat || {}; return !w || !w.kind || (w.kind === "neural" ? !!p.neural : !!p.mic); }
function save(G) {
  if (G.gate) { G.people.S = device(G); out(G, { people: G.people }); return; }   // nobody is signed in: only what speaks and how it looks is kept
  G.store = { app: "song-spark", v: 1, S: G.S, songs: G.songs, cur: G.cur, want: G.want, tracks: G.tracks, place: G.place }; G.dirty = true;
}
function device(G) { var o = {}; DEVICE.forEach(function (k) { o[k] = G.S[k]; }); return o; }
// ---- Small helpers. Every one adds to G.ev, the list of what the window must do.
function out(G, e) { G.ev.push(e); }
function tell(G, text, urgent) { out(G, { say: text, urgent: !!urgent }); }
function blip(G, name) { if (G.S.ui) out(G, { ui: name }); }
function focus(G, zone) { G.focus = zone; }
function song(G) { return G.songs[G.cur] || null; }
function go(G, page) {
  if (G.gate && !/^(signin|newuser|help|settings)$/.test(page)) page = "signin"; G.page = page; G.pv++;
  if (PLACES[page] && !G.gate) { G.resume = null; var to = PLACES[page][0]; if (!G.place || G.place.page !== to) { G.place = { page: to, at: G.at }; save(G); } }
}
function rows(s) { var r = []; s.parts.forEach(function (p, pi) { p.lines.forEach(function (_l, li) { r.push([pi, li]); }); }); return r; }
function spot(G) { var s = song(G), r = rows(s); G.at = clamp(G.at, 0, r.length - 1); return r[G.at]; }
function lineText(G) { var s = song(G), p = spot(G); return s.parts[p[0]].lines[p[1]]; }
function stamp(s) { return JSON.stringify([s.title, s.parts, s.M, s.voice]); }
// How the song is made: for a voice that reads, the tune lies a little above where you talk.
function how(s) { if (s.M.singer !== "meread") return s.M; var l = lines(s).map(function (t) { return (s.voice.read[t] || [])[1]; }).filter(Boolean).sort(function (a, b) { return a - b; }); return Object.assign({}, s.M, { mid: l.length ? clamp(Math.round(l[l.length >> 1]) + 5, 44, 66) : 56 }); }
// Your singing fits as long as the words and the tune are the same.
function fit(s) { return sum(JSON.stringify([s.parts, s.M.style, s.M.key, s.M.tempo, s.M.seed, s.M.mid].concat(s.M.genre || []))); }
function sum(t) { var a = 5381, b = 52711; for (var i = 0; i < t.length; i++) { a = (a * 33 ^ t.charCodeAt(i)) >>> 0; b = (b * 31 + t.charCodeAt(i)) >>> 0; } return a.toString(36) + b.toString(36); }
// The different lines of the song, to read. A very long line is two.
var kept = { k: "", l: [] };
function lines(s) { var k = JSON.stringify(s.parts); if (kept.k !== k) { var l = []; SST.compose(s, { style: "pop", singer: "woman", seed: 1, key: 0 }).voc.forEach(function (v) { if (l.indexOf(v.text) < 0) l.push(v.text); }); kept = { k: k, l: l }; } return kept.l; }
function haveRead(s) { return lines(s).filter(function (t) { return s.voice.read[t]; }).length; }
function plan(s) { var P = SST.compose(s, how(s)), k = (SST.who(s.M.singer) || {}).kind; if (k === "sing" && s.voice.take) P.rec = { id: s.voice.take.id, at: s.voice.take.at, shift: s.M.shift / 1000, tune: s.M.tune }; if (k === "read") { P.reads = {}; lines(s).forEach(function (t) { if (s.voice.read[t]) P.reads[t] = s.voice.read[t][0]; }); } return P; }
// All recordings that a song still uses. The window throws the others away when the app starts.
function recs(G) { var l = []; G.songs.forEach(function (s) { if (s.voice.take) l.push(s.voice.take.id); Object.keys(s.voice.read).forEach(function (k) { l.push(s.voice.read[k][0]); }); }); return l; }
function isReady(G) { var s = song(G); return !!s && G.ready === stamp(s); }
// Before a change: keep how it was, for undo.
function mark(G) { G.undo.push({ s: clone(song(G)), at: G.at }); if (G.undo.length > 80) G.undo.shift(); G.redo = []; }
function changed(G) { if (G.playing) stop(G); G.pos = 0; G.pv++; save(G); }
function undo(G, a, b, word) {
  if (!song(G) || !G[a].length) { blip(G, "edge"); tell(G, "Nothing to " + word + "."); return; } var u = G[a].pop(); G[b].push({ s: clone(song(G)), at: G.at }); G.songs[G.cur] = u.s; G.at = u.at; changed(G);
  if (!/^(lyrics|music|sing|read)$/.test(G.page)) go(G, "lyrics"); if (G.page === "lyrics") focus(G, "lines"); tell(G, word === "undo" ? "Undone." : "Done again.");
}
// There is no most: you can have as many songs as you like.
function add(G, s) { stop(G); var base = s.title, k = 2, taken = Object.create(null); G.songs.forEach(function (x) { taken[x.title] = 1; }); while (taken[s.title]) s.title = base.slice(0, 55) + " " + k++; G.songs.push(s); G.cur = G.songs.length - 1; G.at = 0; G.part = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); return true; }
// The list of songs shows 50 at a time, so it is quick with thousands. G.mine is the place in G.songs; the list can also hold only
// the songs with the words that you look for. Gives: all of them, where you are in that, and where the part that is shown begins.
function low(t) { t = String(t || "").toLowerCase(); return (t.normalize ? t.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : t).replace(/[\u2018\u2019']/g, ""); }
function mineAt(G) {
  var q = low(G.find), l = []; G.songs.forEach(function (s, i) { if (!q || low(s.title).indexOf(q) >= 0 || s.parts.some(function (p) { return low(p.lines.join(" ")).indexOf(q) >= 0; })) l.push(i); });
  var p = l.indexOf(G.mine); if (p < 0) { p = 0; if (l.length) G.mine = l[0]; } return { l: l, p: p, from: Math.floor(p / PAGE) * PAGE };
}
// ---- Playing, and making the sound
function stop(G) { if (G.playing) { var p = G.plat.position ? G.plat.position() : 0; G.pos = p || 0; } G.playing = false; out(G, { stop: true }); }
function play(G, from) { G.pos = Math.max(0, from || 0); G.playing = true; out(G, { play: { from: G.pos } }); }
// Does something with the finished sound; makes the sound first when the song is new or was changed.
function need(G, then, again) {
  var s = song(G); if (!s) return; if (isReady(G)) { then_(G, then); return; }
  // It was finished before, maybe days ago: then its sound is in My tracks.
  var had = trackOf(G, s); if (had && !again) { openTrack(G, had, then, stamp(s)); return; }
  var k = (SST.who(s.M.singer) || {}).kind;
  if (k === "neural" && G.plat.chiaki !== "ready") { go(G, "chiaki"); blip(G, "edge"); tell(G, G.plat.chiaki === "getting" ? "Chiaki is still on her way: " + (G.pct || 0) + " percent." : "Chiaki is not on this computer yet. Download her here, or choose another singer."); return; }
  if (k === "sing" && (!s.voice.take || s.voice.take.fit !== fit(s))) { go(G, "sing"); blip(G, "edge"); tell(G, s.voice.take ? "The words or the tune changed after you sang. Sing it again, or go back and press Undo." : "First sing it. This page records you."); return; }
  if (k === "read" && !haveRead(s)) { go(G, "read"); blip(G, "edge"); tell(G, "First read the lyrics aloud. This page records you."); return; }
  G.playing = false; out(G, { stop: true }); G.plan = plan(s); G.making = { stamp: stamp(s), then: then, pct: 0, from: G.page }; G.ready = null; G.trk = null; go(G, "making"); tell(G, "Making your song.", true); out(G, { make: G.plan });
}
function then_(G, w) { if (w[0] === "play") { play(G, w[1]); G.pv++; } else saveNow(G, w[1]); }
function fileName(s) { return s.title.normalize("NFD").replace(/[^A-Za-z0-9 \-]/g, "").replace(/\s+/g, " ").trim().slice(0, 50) || "Song"; }
function saveNow(G, kind) { var s = song(G), n = fileName(s); if (G.playing) stop(G); tell(G, "Saving."); out(G, { save: kind, name: n + "." + kind, plan: kind === "mid" ? SST.compose(s, how(s)) : null, text: kind === "txt" ? SSL.text(s) : null }); G.pv++; }
function toggle(G) { if (G.playing) { stop(G); G.pv++; return; } if (G.page === "tracks") { playTrack(G); return; } if (!song(G)) { tell(G, "There is no song yet. Make some lyrics first."); return; } var P = isReady(G) ? G.plan : null; need(G, ["play", P && G.pos < P.secs - 3 ? G.pos : 0]); }
function skip(G, by) { var T = loaded(G), secs = T ? T.secs : isReady(G) ? G.plan.secs : 0; if (!secs) { blip(G, "edge"); return; } var p = clamp((G.playing && G.plat.position ? G.plat.position() : G.pos) + by, 0, Math.max(0, secs - 2)); if (G.playing) play(G, p); else { G.pos = p; tell(G, where(G)); } }
function where(G) { var T = loaded(G); if (T) return T.title + ". " + time(G.playing && G.plat.position ? G.plat.position() : G.pos) + " of " + time(T.secs) + "."; if (!isReady(G)) return "The song is not made yet."; var p = G.playing && G.plat.position ? G.plat.position() : G.pos, l = SST.lineAt(G.plan, p), i = SST.partAt(G.plan, p); return G.plan.parts[i].name + (l && l.part === G.plan.parts[i].part ? ". " + l.text : "") + ". " + time(p) + " of " + time(G.plan.secs) + "."; }
function time(s) { s = Math.round(s); var m = Math.floor(s / 60); return (m ? plural(m, "minute") + " " : "") + plural(s % 60, "second"); }
// ---- My tracks. The window packs the sound and keeps it; when that is done, the track is in the list.
function loaded(G) { return G.trk ? G.tracks.filter(function (t) { return t.id === G.trk; })[0] || null : null; }
function keepTrack(G) {
  var s = song(G); if (!G.S.keep || !s || trackOf(G, s)) return; var k = trackKey(s), id, taken = {}; for (id in G.keeping) { if (G.keeping[id].key === k) return; taken[G.keeping[id].title] = 1; } G.tracks.forEach(function (t) { taken[t.title] = 1; });
  var title = s.title, n = 2, who = SINGERS.filter(function (x) { return x[0] === s.M.singer; })[0]; while (taken[title]) title = s.title + ", version " + n++; id = "t" + newId().slice(1);
  G.keeping[id] = track({ id: id, title: title, about: SST.styleOf(G.plan).name + ", " + who[1].replace(/^Me: /, "").replace(/, .*$/, "").replace(/^An? /, function (x) { return x.toLowerCase(); }), secs: G.plan.secs, key: k, song: clone(s) }); out(G, { keep: id });
}
function gotTrack(G, r) { r = obj(r); var t = G.keeping[r.id]; if (!t) return; delete G.keeping[r.id]; if (r.ok) { t.size = Math.round(r.size) || 0; G.tracks.push(t); save(G); } else tell(G, "There is not enough room to keep this song in My tracks. You can still hear it and save it as a file now."); if (/^(home|song|tracks|mine)$/.test(G.page)) G.pv++; }
function openTrack(G, t, then, forSong) { if (G.playing) stop(G); G.opening = { id: t.id, then: then, song: forSong || null }; out(G, { status: "Opening " + t.title + "." }); out(G, { open: t.id }); }
function opened(G, r) {
  var O = G.opening, s = song(G); r = obj(r); if (!O || O.id !== r.id) return; G.opening = null;
  if (O.song) { if (!s || stamp(s) !== O.song) return; var t = trackOf(G, s), P = r.ok && t ? plan(s) : null; if (!P || Math.abs(P.secs - t.secs) > 0.05) { if (t && !r.ok) { G.tracks = G.tracks.filter(function (x) { return x !== t; }); save(G); } else if (t) t.key = ""; need(G, O.then, true); return; } G.trk = null; G.plan = P; G.ready = O.song; finished(G, O.then); return; }
  if (!r.ok) { blip(G, "edge"); tell(G, "The sound of this track is not on this device any more, or it is damaged. L opens the song, and P makes it again.", true); return; } G.trk = O.id; G.ready = null; G.pos = 0; G.pv++; if (O.then[0] === "play") play(G, 0); else saveTrack(G);
}
function finished(G, then) { G.part = 0; go(G, then[0] === "play" ? "song" : "save"); then_(G, then); }
function saveTrack(G) { var t = loaded(G); if (!t) return; if (G.playing) stop(G); tell(G, "Saving."); out(G, { save: "wav", name: fileName(t) + ".wav", plan: null, text: null }); G.pv++; }
function playTrack(G) { var t = G.tracks[G.track]; if (!t) { blip(G, "edge"); tell(G, "There are no tracks yet."); return; } if (G.trk === t.id) { play(G, G.pos < t.secs - 3 ? G.pos : 0); G.pv++; } else openTrack(G, t, ["play", 0]); }
function tracks(G, what) {
  var t = G.tracks[G.track]; if (!t) return;
  switch (what) {
  case "enter": if (G.playing && G.trk === t.id) { stop(G); G.pv++; } else playTrack(G); return;
  case "save": if (G.trk === t.id) saveTrack(G); else openTrack(G, t, ["save"]); return;
  case "link": copyLink(G, Object.assign(clone(t.song), { title: t.title })); return;
  case "flac": if (G.playing) stop(G); tell(G, "Saving."); out(G, { save: "flac", track: t.id, name: fileName(t) + ".flac", plan: null, text: null }); G.pv++; return;
  case "all": if (G.plat.name === "android") return; if (G.playing) stop(G); tell(G, "Saving " + plural(G.tracks.length, "track") + "."); out(G, { saveall: G.tracks.map(function (x) { return { id: x.id, name: fileName(x) + ".flac" }; }) }); G.pv++; return;
  case "song": { if (G.playing) stop(G); var i = G.songs.findIndex(function (s) { return trackKey(s) === t.key; }); if (i >= 0) opens(G, i); else { add(G, tidy(clone(t.song), G.songs.length)); go(G, "lyrics"); focus(G, "lines"); tell(G, "The song was changed or deleted since then, so here it is again, as a new song: " + song(G).title + "."); } return; }
  case "delete": if (G.sure !== t.id) { G.sure = t.id; G.pv++; tell(G, "Press again to delete the track " + t.title + ". It cannot be brought back. The song itself stays."); return; } G.sure = null; if (G.trk === t.id) { stop(G); G.trk = null; G.pos = 0; } G.tracks.splice(G.track, 1); G.track = clamp(G.track, 0, Math.max(0, G.tracks.length - 1)); out(G, { untrack: t.id }); save(G); G.pv++; blip(G, "gone"); if (G.tracks.length) focus(G, "tracks"); tell(G, "Deleted the track " + t.title + "."); return;
  }
}
function opens(G, i) { stop(G); G.cur = i; G.at = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); go(G, "lyrics"); focus(G, "lines"); tell(G, song(G).title + " is open."); }
function space(t) { var n = t.reduce(function (a, x) { return a + x.size; }, 0) / 1e6; return n < 1 ? "less than 1 megabyte" : plural(Math.round(n), "megabyte"); }
// ---- Links. The whole song is in the link, after the #, so nothing is uploaded, and the web server does not get to see it.
// The page makes the same song again. Recordings do not fit in a link: a built-in singer takes their place.
var SITE = "https://jhdrummer3.github.io/melody-sparkler/", B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function packText(t) { t = unescape(encodeURIComponent(t)); var o = ""; for (var i = 0; i < t.length; i += 3) { var n = t.charCodeAt(i) << 16 | (t.charCodeAt(i + 1) || 0) << 8 | (t.charCodeAt(i + 2) || 0), k = Math.min(3, t.length - i) + 1; for (var j = 0; j < k; j++) o += B64[n >> 18 - 6 * j & 63]; } return o; }
function openText(t) { var o = "", n = 0, k = 0; for (var i = 0; i < t.length; i++) { n = (n << 6 | B64.indexOf(t[i])) & 0xffff; k += 6; if (k >= 8) { k -= 8; o += String.fromCharCode(n >> k & 255); } } return decodeURIComponent(escape(o)); }
function isMe(s) { return /^(sing|read)$/.test((SST.who(s.M.singer) || {}).kind); }
function link(s) { var M = clone(s.M); if (isMe(s)) M.singer = SST.who(M.singer, M.mid).back; var t = JSON.stringify([1, s.title, s.theme, s.parts.map(function (p) { return [p.t].concat(p.lines); }), M]); return SITE + "#song=" + packText(t) + "." + sum(t); }
// Gives back the song, or null when the link is not whole.
function unlink(text) {
  var m = /#song=([\w-]{20,60000})\.([0-9a-z]+)/.exec(String(text || "").replace(/\s+/g, "")); if (!m) return null;
  try { var t = openText(m[1]), x = JSON.parse(t); if (sum(t) !== m[2] && m[2].indexOf(sum(t)) !== 0 || x[0] !== 1) return null; var s = tidy({ title: x[1], theme: x[2], parts: x[3].map(function (p) { return { t: p[0], lines: p.slice(1) }; }), M: x[4] }, 0); return s.parts.length && !isMe(s) ? s : null; } catch (e) { return null; }
}
function copyLink(G, s) { out(G, { clip: link(s) }); blip(G, "copy"); var k = (SST.who(s.M.singer) || {}).kind; tell(G, "The link to " + s.title + " is copied. Paste it in a message. Whoever opens it can hear the song." + (isMe(s) ? " Your own voice does not go along: a singer of the app sings it." : k === "neural" ? " Chiaki sings only where she is installed. On the web page, a built-in singer sings it." : "")); }
function openLink(G, text) {
  var s = unlink(text); if (!s) { blip(G, "edge"); tell(G, String(text || "").trim() ? "That is not a whole link to a song. Copy all of it, and try again." : "Paste a link in the box first."); return; } if (G.gate) { G.gift = s; tell(G, "Somebody sent you a song: " + s.title + ". Sign in, and it opens."); return; } gift(G, s);
}
// It becomes one of your songs, but only once.
function gift(G, s) {
  G.gift = null; if (G.playing) stop(G); if (!canSing(G.plat, s.M.singer)) s.M.singer = SST.who(s.M.singer).back; var k = trackKey(s), i = G.songs.findIndex(function (x) { return x.title === s.title && trackKey(x) === k; });
  if (i < 0) add(G, s); else { stop(G); G.cur = i; G.at = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); } go(G, "gift"); blip(G, "done"); tell(G, "A song for you: " + song(G).title + ". P plays it.");
}
// ---- Signing in and out
function become(G, stored, id) {
  var N = newApp(stored, G.plat, G.people, id), old = G.S; if (!stored) { DEVICE.forEach(function (k) { N.S[k] = old[k]; }); N.first = false; } Object.keys(N).forEach(function (k) { if (!/^(ev|pv|asked|pct|told)$/.test(k)) G[k] = N[k]; }); G.focus = null; G.saved = null; G.gone = null; G.sure = null; G.draft = null; G.extra = null; G.pv++;
}
function enter(G, p) { G.people.who = G.stay ? p.id : ""; G.entering = { id: p.id }; out(G, { people: G.people }); out(G, { enter: p.slot }); }
function tellResume(G) { return G.resume ? " C goes on where you were: " + resumeText(G) + "." : ""; }
function resumeText(G) { var x = PLACES[G.resume.page]; return x[1] + (G.resume.page === "tracks" ? "" : song(G).title); }
function newPass(G, vals) { var a = String(vals.upass || ""), b = String(vals.upass2 || ""); if (a === b) return true; G.wrong++; G.pv++; blip(G, "edge"); tell(G, "The two passwords are not the same. Type both again."); return false; }
function user(G, what, value, vals) {
  var p = person(G), L = G.people.list, name = small(vals.uname, 40), taken = function (me) { return L.some(function (q) { return q !== me && low(q.name) === low(name); }); };
  switch (what) {
  case "pick": if (L.some(function (q) { return q.id === value; })) { G.pick = value; G.wrong++; G.pv++; } return;
  case "stay": G.stay = !!value; G.pv++; return;
  case "hint": { var h = L.filter(function (q) { return q.id === G.pick; })[0]; tell(G, h && h.hint ? "The hint is: " + h.hint + "." : "There is no hint for this name."); return; }
  case "in": { if (!G.gate) return; var q = L.filter(function (x) { return x.id === G.pick; })[0]; if (!q) return; if (!right(q, String(vals.upass || ""))) { G.wrong++; G.pv++; blip(G, "edge"); tell(G, vals.upass ? "That is not the password of " + q.name + ". Try again." : "Type your password first."); return; } enter(G, q); return; }
  case "new": {
    if (!G.gate && L.length) return; if (!name) { blip(G, "edge"); tell(G, "Type your name first."); return; } if (taken(null)) { blip(G, "edge"); tell(G, "There is an account with this name already. Choose another name."); return; } if (!newPass(G, vals)) return;
    var first = !L.length, n = { id: "p" + newId().slice(1), name: name, slot: first ? G.people.free : "p" + newId().slice(1), salt: "", hash: "", n: ROUNDS, hint: small(vals.uhint, 100) }; lock(n, String(vals.upass || "")); L.push(n);
    if (!first) { enter(G, n); return; } G.person = G.pick = n.id; G.people.who = G.stay ? n.id : ""; out(G, { people: G.people }); go(G, "home"); blip(G, "done"); tell(G, "Your account is made, and you are signed in as " + n.name + "." + (G.songs.length ? " Your " + plural(G.songs.length, "song") + " " + (G.songs.length === 1 ? "is" : "are") + " in it." : "")); return;
  }
  case "entered": { var E = G.entering; if (!E) return; G.entering = null; value = obj(value); if (value.bad) { G.people.who = ""; out(G, { people: G.people }); go(G, "signin"); blip(G, "edge"); tell(G, "Your songs cannot be opened now. Close the app, open it, and sign in again. Nothing is lost.", true); return; }
    become(G, value.data || null, E.id); if (value.data) { out(G, { recs: recs(G) }); out(G, { tracks: G.tracks.map(function (t) { return t.id; }) }); } blip(G, "done"); tell(G, "Welcome" + (value.data ? " back" : "") + ", " + person(G).name + ". You have " + plural(G.songs.length, "song") + " and " + plural(G.tracks.length, "track") + "." + tellResume(G), true); if (G.gift) gift(G, G.gift); return; }
  }
  if (!p) return;
  switch (what) {
  case "out": case "drop": {
    if (Object.keys(G.keeping).length) { blip(G, "edge"); tell(G, "Your last song is still going to My tracks. Try again in a moment."); return; }
    if (what === "drop" && G.sure !== "account") { G.sure = "account"; G.pv++; tell(G, L.length > 1 ? "Press again to delete the account " + p.name + ", with " + plural(G.songs.length, "song") + " and " + plural(G.tracks.length, "track") + ". They cannot be brought back." : "Press again to take the account away. Your songs and tracks stay, and nobody has to sign in."); return; }
    G.sure = null; stop(G); G.people.S = device(G); G.people.who = "";
    if (what === "drop") { G.people.list = L = L.filter(function (q) { return q !== p; }); if (!L.length) { G.people.free = p.slot; G.person = ""; out(G, { people: G.people }); go(G, "home"); tell(G, "The account is gone. Your songs and tracks are still here."); return; } }
    out(G, { people: G.people }); if (what === "drop") out(G, { drop: p.slot }); var last = p.id; become(G, null, ""); if (what === "out") G.pick = last; tell(G, what === "out" ? p.name + " is signed out. Everything is saved." : "The account " + p.name + " is deleted.", true); return;
  }
  case "name": if (!name || name === p.name) { blip(G, "edge"); tell(G, "Type another name first."); return; } if (taken(p)) { blip(G, "edge"); tell(G, "There is an account with this name already."); return; } p.name = name; out(G, { people: G.people }); G.pv++; tell(G, "Your name is now " + name + "."); return;
  case "pass": if (!right(p, String(vals.uold || ""))) { G.wrong++; G.pv++; blip(G, "edge"); tell(G, "The old password is not right."); return; } if (!newPass(G, vals)) return; lock(p, String(vals.upass || "")); p.hint = small(vals.uhint, 100); out(G, { people: G.people }); go(G, "account"); blip(G, "done"); tell(G, p.hash ? "Your password is changed." : "You have no password now."); return;
  }
}
// ---- Your own voice. The window records, keeps the recordings on this device, and tells what came out.
function startRead(G, list, text) { if (G.playing) stop(G); G.rec = { mode: "read", list: list, i: 0, n: 0 }; go(G, "recording"); readNext(G, text); }
function readNext(G, intro) {
  var R = G.rec, t = R.list[R.i]; R.id = newId(); G.pv++; var say = (intro ? intro + " " : "") + (G.S.sayLines ? t + "." : ""); out(G, { rec: { id: R.id, mode: "line", text: say.trim() } });
}
function startSing(G) {
  var s = song(G), P = SST.compose(s, how(s)); P.guide = G.S.guide; if (G.playing) stop(G); out(G, { stop: true }); G.plan = P; G.ready = null; G.trk = null; G.making = { stamp: null, then: ["sing"], pct: 0, from: "sing" }; go(G, "making"); tell(G, "Getting the band ready.", true); out(G, { make: P });
}
function stopRec(G, keep) { var R = G.rec; if (!R) return; if (R.mode === "sing" && keep) { out(G, { unrec: "keep" }); return; } G.rec = null; out(G, { unrec: "away" }); out(G, { stop: true }); go(G, R.mode); if (R.mode === "read") focus(G, "reads"); tell(G, R.mode === "read" ? "Stopped. " + readState(song(G)) : "Stopped. Nothing is kept.", true); }
function readState(s) { var n = lines(s).length, h = haveRead(s); return h === n ? "All " + plural(n, "line") + " are read." : h + " of " + plural(n, "line") + (h === 1 ? " is" : " are") + " read."; }
var MIC = "The microphone does not work, or the app may not use it. Look in the settings of this device, and try again.";
function gotRec(G, r) {
  var R = G.rec, s = song(G); if (!R || !r || r.id !== R.id || !s) return;
  if (r.why === "mic") { G.rec = null; out(G, { stop: true }); go(G, R.mode); blip(G, "edge"); tell(G, MIC, true); return; }
  if (R.mode === "sing") { G.rec = null; out(G, { stop: true }); if (!r.ok) { go(G, "sing"); blip(G, "edge"); tell(G, "I did not hear you, so nothing is kept. Is the microphone on?", true); return; } mark(G); s.voice.take = { id: r.id, at: +r.at || 0, fit: fit(s) }; s.M.shift = 0; save(G); go(G, "sing"); need(G, ["play", 0]); return; }
  if (!r.ok) { if (++R.n < 3) { readNext(G, "I did not hear you. Again, after the beep."); return; } G.rec = null; go(G, "read"); focus(G, "reads"); blip(G, "edge"); tell(G, "I did not hear you, so I stopped. Is the microphone on? " + readState(s), true); return; }
  if (!R.i) mark(G); R.n = 0; s.voice.read[R.list[R.i]] = [r.id, +r.mid || 0]; save(G); if (++R.i < R.list.length) { readNext(G); return; }
  G.rec = null; go(G, "read"); focus(G, "reads"); blip(G, "done"); tell(G, readState(s) + (haveRead(s) === lines(s).length ? " P makes the song." : ""), true);
}
function mine(G, what, value) {
  var s = song(G); if (!s) return; var L = lines(s), left = L.filter(function (t) { return !s.voice.read[t]; }), t = L[clamp(G.readAt, 0, L.length - 1)];
  switch (what) {
  case "read": G.readAt = 0; startRead(G, left.length ? left : L, G.S.sayLines ? "I say a line, and after the beep you read it aloud. When you are silent, the next line comes." : "Read a line aloud after each beep."); return;
  case "one": startRead(G, [t], "After the beep."); return;
  case "hear": if (s.voice.read[t]) out(G, { hearrec: s.voice.read[t][0] }); else { blip(G, "edge"); tell(G, "This line is not read yet."); } return;
  case "sing": startSing(G); return;
  case "forget": if (!s.voice.take && !Object.keys(s.voice.read).length) { blip(G, "edge"); tell(G, "There are no recordings for this song."); return; } mark(G); s.voice = voice(null); changed(G); blip(G, "gone"); tell(G, "Your recordings of this song are taken away. Control Z brings them back, until the app closes."); return;
  }
}
// ---- Chiaki: she is downloaded once, only when you ask for her.
function chiaki(G, what, value) {
  if (!G.plat.neural) return;
  switch (what) {
  case "get": if (G.plat.chiaki === "none") { G.plat.chiaki = "getting"; G.pct = 0; G.told = 0; G.pv++; out(G, { chiaki: "get" }); tell(G, "Downloading Chiaki. You can go on with your song, and you hear when she is ready."); } return;
  case "stop": if (G.plat.chiaki === "getting") { G.plat.chiaki = "none"; G.pv++; out(G, { chiaki: "stop" }); tell(G, "Stopped."); } return;
  case "drop": if (G.plat.chiaki === "ready") { G.plat.chiaki = "none"; G.pv++; out(G, { chiaki: "drop" }); tell(G, "Chiaki is taken off this computer."); } return;
  case "pct": if (G.plat.chiaki === "getting") { G.pct = Math.round(value); if (G.page === "chiaki") G.pv++; if (!G.rec && !G.playing && G.pct >= G.told + 25 && G.pct < 100) { G.told = Math.floor(G.pct / 25) * 25; tell(G, "Chiaki: " + G.told + " percent."); } } return;
  case "ready": G.plat.chiaki = "ready"; G.pv++; if (!G.rec) { blip(G, "done"); tell(G, "Chiaki is ready to sing. Choose her at Who sings."); } return;
  case "bad": G.plat.chiaki = "none"; G.pv++; if (!G.rec) { blip(G, "edge"); tell(G, { room: "There is not enough room on this computer for Chiaki. She needs 1200 megabytes free while she is installed.", sum: "What came was not the real Chiaki, so it was thrown away. Try again later.", runner: "This computer cannot run Chiaki yet. On Fedora, install the package python3-onnxruntime, and try again. Your other singers go on working." }[value] || "Chiaki could not be downloaded. Is the internet on? Try again later.", true); } return;
  }
}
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
  var s = tidy({ title: x.title, theme: W.theme, parts: x.parts, M: { style: x.style, singer: old ? old.M.singer : "woman", mid: old ? old.M.mid : 56 } }, G.songs.length); if (!add(G, s)) return; blip(G, "done"); go(G, "lyrics"); focus(G, "lines"); tell(G, "Your lyrics are ready: " + s.title + ". Up and Down read them line by line. M goes on to the music.");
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
  var W = G.want, s = song(G); if (kind === "new") return W.idea ? { kind: kind, idea: W.idea, size: W.size, style: W.genre || (W.style === "any" ? "any" : SST.BY[W.style].name) } : null; if (!s) return null;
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
  else { var ch = x.parts.filter(function (p) { return p.t === "chorus"; })[0] || x.parts[0], th = x.theme || G.want.theme, mine = G.want.genre || G.want.style !== "any", st = mine ? G.want.style : x.style || SSL.THEMES.filter(function (t) { return t.id === th; })[0].style; if (!add(G, tidy({ title: x.title || ch.lines[0].replace(/[.,;!?]+$/, ""), theme: th, parts: x.parts, M: { style: st, genre: mine ? G.want.genre : x.genre, singer: s ? s.M.singer : "woman", mid: s ? s.M.mid : 56 } }, G.songs.length))) return; }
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
var own = function (g) { return g ? [["own", "My own: " + g]] : []; };
var btn = function (label, act, key, main, desc) { return { t: "button", label: label, act: act, key: key || null, main: !!main, desc: desc || null }; };
var choose = function (label, act, value, options) { return { t: "choose", label: label, act: act, value: value, options: options }; };
var HELP = [
  ["What Melody Sparkler does", "It makes a whole song with you. First the lyrics, then the music. The app writes a tune for your words, and a singer and a band perform it. You can save the song as a sound file."],
  ["Lyrics, made for you", "Choose what the song is about. You can put in a name, a thing or a place, and the line that comes back in the chorus. Then press Write the lyrics."],
  ["An AI helper", "You can also ask an AI to write the lyrics, to change them, or to give you lines. Say in your own words what the song is about. There are three ways. One: copy the request, paste it into any AI you use, and paste the answer back. That needs nothing. Two: Claude, on the internet, with a key of your own. A key comes from platform.claude.com, and Claude costs money, usually a few cents for a song. Three, on a computer: the free program Ollama from ollama.com. It works without the internet and is slower and simpler. Choose on the page Set up the AI."],
  ["What an AI gets", "Nothing, until you press a button that asks it. Then it gets what you typed for it, and the lyrics it must change. Claude is made by the company Anthropic, which can keep requests for 30 days or more. Your key stays on your device. An AI can make mistakes, or write a line that is like a song that exists, so read the lyrics before you share them."],
  ["Your own lyrics", "Type or paste your words. Leave an empty line between the parts. You can write Verse, Chorus or Bridge on a line of its own over a part. A chorus that has the same words each time is found by itself."],
  ["Change the lyrics", "Up and Down go from line to line. Enter changes a line, and gives you words and whole lines that rhyme. N gives two other lines. A adds a line. Delete takes one away. Control with Up or Down moves a line. Control Z takes back a change. When you change a chorus, the other choruses change with it."],
  ["The music", "M goes to the music. Choose a style, who sings, the speed and the key, and press Make the song. T gives the same words another tune. Every tune has a number, so a tune you like stays with the song."],
  ["Any genre of music", "The list of styles has " + SSG.STYLES.length + " genres, from A to Z. You can also type any genre in the box under it, such as zydeco, K-pop or drill. You can mix two, such as country rap or Celtic punk: the last word gives the beat, and the first word gives the players. Words such as slow, fast, sad, happy, acoustic or electronic change it, and so do instruments, such as flute jazz. Then press Use this genre, and the app says how it sounds. When it does not know a name, it says so and makes up a sound. The band is made by the computer, so a genre gets its beat, chords and kind of instruments, but not the finest details of real players."],
  ["Who sings", "Five singers are built in. They work everywhere, and they sound like a computer. On a Windows or Linux computer you can also get Chiaki, a singer made from a real voice. She sings much more clearly, as a woman, as a young man, or as a man with a deep voice. She is free, and a download of 450 megabytes. After that she works without the internet. When you share a song with her, write: Vocal: CHiAKi (DiffSinger)."],
  ["Sing it yourself", "At Who sings, choose Me: I sing it myself. Say how high your voice is, and go to Record my singing. Put on headphones, or the microphone hears the band too. The band plays, and you sing along. Afterwards the app puts your voice on the beat and mixes it with the band. If your voice still comes too early or too late, change that on the music page. You can also let the app move your notes onto the tune."],
  ["Read it, and it sings", "At Who sings, choose Me: I read it. The app says each line, you hear a beep, and you read the line aloud in your normal voice. A line that comes back in the song is read only once. Then the app puts your own voice on the tune. You can change the tune, the speed and the key later without reading again."],
  ["Your recordings", "The microphone is only on after you press a button to record, and you hear when it begins. Recordings stay on this device and are never sent anywhere. The button Take away my recordings removes those of a song."],
  ["Play", "Space plays and stops. Comma goes back 10 seconds, and Period goes on 10 seconds. W says where the song is now."],
  ["My songs", "You can make as many songs as you like. There is no limit, only the room on your device. The list shows 50 at a time, and Up and Down go on to the next 50 by themselves. Home and End go to the first and the last song. With more than 10 songs there is a box to find one by a word from its name or its lyrics."],
  ["My tracks", "When a song is finished, it goes to My tracks by itself, with its sound. K on the first page goes there. Enter plays a track and stops it, D downloads it, and Delete takes it away. When you change a song and make it again, you get a new track, so you can compare. A track is a finished recording: taking away a song or your recordings does not take away the track. A song of 3 minutes takes about 20 megabytes. In the settings you can turn this off."],
  ["Links to your songs", "C copies a link to a song. It is on the page of a finished song, in My songs and in My tracks, and on the page Song links. Paste the link in a message or an email. Whoever opens it gets a web page that makes the same song and plays it. They do not need the app. The words and the tune are inside the link, and the song is not put on the internet, but everyone who has the link can read and hear it. Your own recorded voice does not go along, and Chiaki does not sing on the web page. To open a link in this app, paste it on the page Song links."],
  ["Saving your progress", "Everything is saved by itself, all the time. Control S, or the button Save my progress, saves it now and tells you that it worked. When you open the app again, the first button goes on where you were."],
  ["Sign in", "You can make an account with a name and a password. It is on this device only. There is no website behind it, so an account does not go to your other devices. Everyone who uses this device can have an account, with songs, tracks, recordings and settings of their own. The password keeps others out of your songs in this app, but it does not lock the files on the disk. Nobody can send you a new password when you forget it, so write a hint for yourself."],
  ["Download your songs", "D downloads a song as a WAV file, which every program can play. It is on the page of a finished song and in My tracks. In My songs there is a button for it too; a song that is not finished is made first. In My tracks, F gives a FLAC file: it is smaller and sounds the same, and most players know it. On a computer, A downloads all your tracks. The files go in the folder Melody Sparkler in your music folder. A phone asks where to put the file, and a web browser puts it with your downloads. MIDI is for other music programs, with the tune, the words and the band. The lyrics can be saved as text."],
  ["Help the singer", "The singers say words the way a dictionary does. If a name or a word is sung wrong, write it the way it sounds. Lines of 6 to 12 syllables sing best."],
  ["Keys everywhere", "Escape goes back. F1 is help. F2 changes what speaks. F4 makes the music softer when something speaks. The letter at the start of a button presses that button."],
  ["Whose song is it", "The lines that Melody Sparkler gives you were written for this app, and the tunes are made new. You may use the songs you make in any way you like. For words from an AI, the rules of that AI count too."]
];
function view(G) {
  var s = song(G), v = { id: G.page, title: "", lines: [], items: [], back: G.page === "home" ? null : "page:home" }, I = v.items, back = function (to, label) { v.back = to || "page:home"; I.push(btn(label || "Back", v.back)); }, playBtn = function () { return btn(G.playing ? "P. Stop" : "P. Play the song", "play", "p", true); };
  var me = person(G), staying = { t: "check", label: "Stay signed in on this device", act: "u:stay", value: G.stay }, secret = function (id, label, submit) { return { t: "entry", id: id, label: label, value: "", secret: true, long: true, submit: submit, turn: G.wrong }; };
  if (G.page === "signin") {
    var pk = G.people.list.filter(function (q) { return q.id === G.pick; })[0] || G.people.list[0]; v.back = null; v.title = "Sign in to " + NAME; v.lines = [pk.hash ? "Choose your name, and type your password." : "Choose your name. " + pk.name + " has no password."];
    I.push(choose("Your name", "u:pick", pk.id, G.people.list.map(function (q) { return [q.id, q.name]; }))); if (pk.hash) I.push(secret("upass", "Password", "u:in")); I.push(btn("Sign in", "u:in", null, true)); I.push(staying); if (pk.hint) I.push(btn("Tell me my hint", "u:hint")); I.push(btn("Make a new account", "page:newuser")); I.push(btn("Settings", "page:settings")); I.push(btn("F1. Help", "page:help")); if (G.plat.canQuit) I.push(btn("Quit", "quit"));
  } else if (G.page === "newuser") {
    v.title = "Make an account"; v.lines = ["The account is on this device. Only the name is needed."]; I.push({ t: "entry", id: "uname", label: "Your name", value: "" }); I.push(secret("upass", "Password. It may stay empty")); I.push(secret("upass2", "The same password again")); I.push({ t: "entry", id: "uhint", label: "A hint for when you forget it. Everyone can read it", value: "", long: true, submit: "u:new" }); I.push(staying); I.push(btn("Make my account", "u:new", null, true));
    I.push({ t: "text", text: (!G.gate && G.songs.length ? "Your " + plural(G.songs.length, "song") + " will be in this account. " : "") + "The password keeps others out of your songs in this app. It does not lock the files on the disk. Nobody can send you a new one, so remember it well." }); back();
  } else if (G.page === "links") {
    v.title = "Song links"; v.lines = [s ? "Open now: " + s.title + ". A link lets others hear it on a web page." : "When you have a song, you can copy a link to it here."]; if (s) { I.push(btn("C. Copy the link to " + s.title, "link:copy", "c", true)); I.push(btn("O. Choose another song", "page:mine", "o")); }
    I.push({ t: "area", id: "link", small: true, label: "Paste a link that somebody sent you", value: "" }); I.push(btn("Open this link", "link:open", null, !s)); back();
  } else if (G.page === "gift") {
    v.title = "A song for you: " + s.title; v.lines = ["It has " + plural(rows(s).length, "line") + ", and the sound is " + SST.styleOf(s.M).name + ". It is now in My songs."]; I.push(btn("P. Play the song", "play", "p", true)); I.push(btn("L. Read the lyrics", "page:lyrics", "l")); I.push(btn("M. Change the music", "page:music", "m")); back("page:home", "Go to the first page");
  } else if (G.page === "account") {
    v.title = "My account"; v.lines = ["Signed in as " + me.name + ". " + plural(G.songs.length, "song") + " and " + plural(G.tracks.length, "track") + ", all saved by itself."]; I.push(btn("Sign out", "u:out", null, true)); I.push(btn("Save my progress", "now:save")); I.push(btn(me.hash ? "Change my password" : "Choose a password", "page:pass")); I.push({ t: "entry", id: "uname", label: "My name", value: me.name, submit: "u:name" }); I.push(btn("Change my name", "u:name"));
    I.push(btn(G.sure === "account" ? "Yes, I am sure" : G.people.list.length > 1 ? "Delete my account, with my songs and tracks" : "Take my account away, and keep my songs", "u:drop")); back();
  } else if (G.page === "pass") {
    v.title = me.hash ? "Change my password" : "Choose a password"; v.lines = ["Leave the new password empty to have none."]; if (me.hash) I.push(secret("uold", "The old password")); I.push(secret("upass", "The new password")); I.push(secret("upass2", "The new password again")); I.push({ t: "entry", id: "uhint", label: "A hint for when you forget it. Everyone can read it", value: me.hint, long: true, submit: "u:pass" }); I.push(btn("Keep this password", "u:pass", null, true)); back("page:account");
  } else if (G.page === "tracks") {
    var TT = G.tracks, n0 = Object.keys(G.keeping).length; G.track = clamp(G.track, 0, Math.max(0, TT.length - 1)); var from = Math.floor(G.track / PAGE) * PAGE; v.title = "My tracks"; v.lines = [TT.length ? plural(TT.length, "track") + ", " + space(TT) + ". The newest is at the end. Up and Down to choose. Enter plays." : n0 ? "Your first track is on its way." : "There are no tracks yet. When a song is finished, it comes here by itself."]; if (TT.length && n0) v.lines.push("One more is on its way."); if (G.saved) v.lines.push(G.saved);
    if (TT.length) { I.push({ t: "zone", id: "tracks", label: "My tracks", list: true, wrap: 1, cur: G.track - from, cells: TT.slice(from, from + PAGE).map(function (t, k) { return { label: t.title + ". " + t.about + ", " + time(t.secs) + (TT.length > PAGE ? ", " + (from + k + 1) + " of " + TT.length : ""), text: t.title, sub: t.about + ", " + time(t.secs) }; }) }); I.push(btn(G.playing ? "P. Stop" : "P. Play it", "play", "p", true)); I.push(btn("D. Download it, a WAV file", "track:save", "d")); I.push(btn("F. Download it as FLAC, a smaller file that sounds the same", "track:flac", "f")); I.push(btn("C. Copy the link to it", "track:link", "c")); I.push(btn("L. Open its lyrics and music", "track:song", "l")); I.push(btn(G.sure === TT[G.track].id ? "Yes, delete " + TT[G.track].title : "Delete it", "track:delete")); if (TT.length > 1 && G.plat.name !== "android") I.push(btn("A. Download all my tracks, as FLAC", "track:all", "a")); }
    if (G.songs.length) I.push(btn("O. My songs, " + G.songs.length, "page:mine", "o")); back();
  } else if (G.page === "home") {
    v.title = NAME; v.lines = [(me ? "Signed in as " + me.name + ". " : "") + (s ? "Open now: " + s.title + ", " + plural(rows(s).length, "line") + "." : "Make a song in two steps: first the lyrics, then the music.")];
    if (G.resume) I.push(btn("C. Go on where I was: " + resumeText(G), "resume", "c", true));
    I.push(btn("1. Make lyrics for me", "page:make", "1", !s)); I.push(btn("2. Write or paste my own lyrics", "page:write", "2")); I.push(btn("3. Make lyrics with an AI helper", "page:ai", "3"));
    if (s) { I.push(btn("L. Read or change the lyrics", "page:lyrics", "l")); I.push(btn("M. Add the music", "page:music", "m", !G.resume)); I.push(btn(G.playing ? "P. Stop" : "P. Play the song", "play", "p")); I.push(btn("O. My songs, " + G.songs.length, "page:mine", "o")); I.push(btn("S. Download the song, and more", "page:save", "s")); }
    if (s || G.tracks.length) { I.push(btn("K. My tracks, " + G.tracks.length, "page:tracks", "k")); I.push(btn("Save my progress", "now:save")); } I.push(me ? btn("U. My account: " + me.name, "page:account", "u") : btn("U. Make an account, to sign in", "page:newuser", "u"));
    I.push(btn("N. Song links", "page:links", "n")); I.push(btn("Settings", "page:settings")); I.push(btn("Set up the AI", "page:aiset")); if (G.plat.neural) I.push(btn("Better singer: Chiaki", "page:chiaki")); I.push(btn("F1. Help", "page:help")); if (G.plat.canQuit) I.push(btn("Quit", "quit"));
  } else if (G.page === "make") {
    var W = G.want; v.title = "Make lyrics for me"; v.lines = ["Only the first choice is needed. The three boxes may stay empty."];
    I.push(choose("What is the song about", "w:theme", W.theme, SSL.THEMES.map(function (t) { return [t.id, t.name]; }))); I.push({ t: "entry", id: "name", label: "A name to put in the song", value: W.name, submit: "w:go" }); I.push({ t: "entry", id: "thing", label: "A thing or place, such as: the old blue truck", value: W.thing, submit: "w:go" }); I.push({ t: "entry", id: "hook", label: "The line that comes back in the chorus", value: W.hook, submit: "w:go", long: true });
    I.push(choose("How long", "w:size", W.size, SIZES)); I.push(btn("Write the lyrics", "w:go", null, true)); back();
  } else if (G.page === "ai") {
    v.title = "Make lyrics with an AI helper"; v.lines = [ready(G) ? "Say what the song is about, and " + whoAI(G) + " writes it." : "Say what the song is about. Then copy the request to any AI you use, or set up an AI in this app."];
    I.push({ t: "area", id: "idea", small: true, label: "What is the song about? Use your own words", value: G.want.idea }); I.push(choose("Style", "w:style", G.want.genre ? "own" : G.want.style, own(G.want.genre).concat(STYLES))); I.push({ t: "entry", id: "genre", label: "Or type any genre, such as: Celtic punk", value: G.want.genre, submit: "w:genre" }); I.push(choose("How long", "w:size", G.want.size, SIZES));
    if (ready(G)) I.push(btn("Write the lyrics", "ai:new", null, true)); I.push(btn("Copy the request, for any AI", "ai:copy", null, !ready(G))); I.push(btn("Paste an answer", "page:aipaste")); I.push(btn("Set up the AI", "page:aiset")); back();
  } else if (G.page === "aichange") {
    v.title = "Ask an AI to change " + s.title; v.lines = ["You get the whole song back. Control Z brings the old lyrics back."]; I.push({ t: "area", id: "wish", small: true, label: "What must be different? Such as: make verse 2 happier", value: G.wish });
    if (ready(G)) I.push(btn("Change the lyrics", "ai:change", null, true)); I.push(btn("Copy the request, for any AI", "ai:copychange", null, !ready(G))); I.push(btn("Set up the AI", "page:aiset")); back("page:lyrics", "Back to the lyrics");
  } else if (G.page === "aipaste") {
    v.title = "Paste the answer of the AI"; v.lines = ["Paste the whole answer. Melody Sparkler finds the song in it."]; I.push({ t: "area", id: "answer", label: "The answer", value: "" }); I.push(btn("Use this song", "ai:use", null, true)); if (G.pasteFor === "change" && s) back("page:aichange"); else back("page:ai");
  } else if (G.page === "aiset") {
    var C = G.S.ai === "claude", O = G.S.ai === "local"; v.title = "Set up the AI"; v.lines = ["You can always copy a request to any AI. Here you choose one that this app asks by itself."];
    I.push(choose("Which AI", "set:ai", G.S.ai, [["off", "None"], ["claude", "Claude, on the internet, with your own key"]].concat(G.plat.local ? [["local", "Ollama, free, on this computer"]] : [])));
    if (C) { if (G.plat.hasKey) { I.push(choose("Model", "set:aiModel", G.S.aiModel, SSA.MODELS)); I.push(btn("Check that it works", "ai:check", null, true)); I.push(btn("Forget my key", "ai:forget")); } else { I.push({ t: "entry", id: "key", label: "Your Claude key", value: "", secret: true, long: true, submit: "ai:keep" }); I.push(btn("Keep this key, and check it", "ai:keep", null, true)); } I.push({ t: "text", text: "You make a key at platform.claude.com, with an account that has some credit. It is not the same as a Claude subscription. A song usually costs a few cents. What you ask is sent to Anthropic, the maker of Claude." + (G.people.list.length ? " Everyone who signs in on this device uses the same key." : "") }); }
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
    var M = s.M, st = SST.styleOf(M); v.title = "Music for " + s.title; v.lines = ["Choose how it sounds, and press Make the song.", "The sound now: " + SSG.tell(st, M.tempo) + "."];
    I.push(choose("Style", "m:style", M.genre ? "own" : M.style, own(M.genre).concat(SSG.LIST.map(function (x) { return [x.id, x.name]; })))); I.push({ t: "entry", id: "genre", label: "Or type any genre, such as: Celtic punk", value: M.genre, submit: "m:genre" }); I.push(btn("Use this genre", "m:genre")); I.push(choose("Who sings", "m:singer", M.singer, SINGERS.filter(function (x) { return canSing(G.plat, x[0]); })));
    var kd = (SST.who(M.singer) || {}).kind;
    if (kd === "neural" && G.plat.chiaki !== "ready") I.push(btn(G.plat.chiaki === "getting" ? "Chiaki is on her way" : "Get Chiaki, she is not on this computer yet", "page:chiaki"));
    if (kd === "sing") { I.push(choose("How high is your voice", "m:mid", M.mid, HIGH)); I.push(btn(s.voice.take && s.voice.take.fit === fit(s) ? "R. Record my singing again" : "R. Record my singing", "page:sing", "r")); if (s.voice.take) { I.push(choose("My voice comes", "m:shift", M.shift, [-400, -360, -320, -280, -240, -200, -160, -120, -80, -40, 0, 40, 80, 120, 160, 200, 240, 280, 320, 360, 400].map(function (n) { return [n, n ? Math.abs(n) + " thousandths of a second " + (n < 0 ? "earlier" : "later") : "as the app put it"]; }))); I.push({ t: "check", label: "Move my notes onto the tune", act: "m:tune1", value: M.tune }); } }
    if (kd === "read") I.push(btn("R. Read the lyrics aloud. " + readState(s), "page:read", "r")); I.push({ t: "check", label: "More voices in the chorus", act: "m:harmony", value: M.harmony });
    I.push(choose("Speed, in beats a minute", "m:tempo", M.tempo, [[0, "As the style wants it, " + st.tempo]].concat([50, 60, 66, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 170, 180, M.tempo].filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort(function (a, b) { return a - b; }).map(function (n) { return [n, String(n)]; }))));
    I.push(choose("Key", "m:key", M.key, [[-1, "The best one for the singer"]].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (n) { return [n, cap(CST.sayNote(n, "key")) + " " + st.mode]; })))); I.push(choose("How loud the band is", "m:band", M.band, [[40, "Soft"], [60, "A little softer"], [80, "Normal"], [100, "Louder"], [120, "Loud"]].concat([40, 60, 80, 100, 120].indexOf(M.band) < 0 ? [[M.band, String(M.band)]] : [])));
    I.push(btn(G.playing ? "P. Stop" : isReady(G) ? "P. Play the song" : "P. Make the song", "play", "p", true)); I.push(btn("T. Another tune", "m:tune", "t", false, "The same words and style with a new tune")); I.push(btn("L. Back to the lyrics", "page:lyrics", "l")); back();
  } else if (G.page === "sing") {
    v.title = "Sing " + s.title; v.lines = ["Put on headphones, or the microphone hears the band too. The band begins alone, and then you sing."]; v.back = "page:music";
    I.push(btn("R. Start. The band plays and I sing", "me:sing", "r", true)); I.push(choose("What helps me in my ear", "set:guide", G.S.guide, GUIDES)); I.push(btn(G.playing ? "P. Stop" : "P. Hear the song with my singing", "play", "p")); I.push(btn("Take away my recordings", "me:forget")); I.push({ t: "text", text: "The recording stays on this device." }); back("page:music", "Back to the music");
  } else if (G.page === "read") {
    var L = lines(s), hv = haveRead(s); G.readAt = clamp(G.readAt, 0, L.length - 1); v.title = "Read the lyrics of " + s.title; v.lines = [readState(s) + " Read in your normal voice. The app makes it sing."];
    I.push(btn(hv && hv < L.length ? "R. Go on reading" : hv ? "R. Read everything again" : "R. Start reading", "me:read", "r", hv < L.length)); I.push(btn(G.playing ? "P. Stop" : isReady(G) ? "P. Play the song" : "P. Make the song", "play", "p", hv === L.length)); I.push({ t: "check", label: "Say each line to me first", act: "set:sayLines", value: G.S.sayLines });
    I.push({ t: "zone", id: "reads", label: "The lines. Enter records only that line", list: true, wrap: 1, cur: G.readAt, cells: L.map(function (t) { var h = !!s.voice.read[t]; return { label: t + (h ? ", read" : ", not read yet"), text: t, sub: h ? "read" : "not read yet" }; }) });
    I.push(btn("H. Hear how I read this line", "me:hear", "h")); I.push(btn("Take away my recordings", "me:forget")); I.push({ t: "text", text: "The recordings stay on this device." }); back("page:music", "Back to the music");
  } else if (G.page === "recording") {
    var R = G.rec; v.back = "me:away"; if (R.mode === "read") { v.title = "Reading"; v.lines = [R.list[R.i], "Line " + (R.i + 1) + " of " + R.list.length + "."]; I.push(btn("Stop", "me:away", null, true)); }
    else { v.title = "Recording"; v.lines = ["The band plays. Sing!"]; I.push(btn("Stop, and keep what I sang", "me:keep", null, true)); I.push(btn("Stop, and throw it away", "me:away")); }
  } else if (G.page === "chiaki") {
    var st0 = G.plat.chiaki; v.title = "Chiaki, a singer with a real voice"; v.lines = [st0 === "ready" ? "She is on this computer. Choose her at Who sings." : st0 === "getting" ? "Downloading: " + (G.pct || 0) + " percent." : "She is free. It is a download of 450 megabytes, one time. She needs 600 megabytes on this computer."];
    if (st0 === "none") I.push(btn("Download Chiaki", "chiaki:get", null, true)); if (st0 === "getting") I.push(btn("Stop downloading", "chiaki:stop")); if (st0 === "ready") I.push(btn("Take Chiaki off this computer", "chiaki:drop"));
    I.push({ t: "text", text: "Chiaki is a voice for the free singing program DiffSinger. She can sing as a woman, as a young man, or as a man with a deep voice. A song takes her about as long as the singing lasts, and she uses 1200 megabytes of memory while she sings. Nothing about your song is sent anywhere." });
    I.push({ t: "text", text: "You may do what you like with the songs, also sell them. When you share one, write: Vocal: CHiAKi (DiffSinger). You may not use her to pretend to be somebody. Her terms are at chiaki.ch, and in the file terms.txt that comes with her." }); if (s) back("page:music", "Back to the music"); else back();
  } else if (G.page === "making") {
    v.title = G.making.then[0] === "sing" ? "Getting the band ready" : "Making your song"; v.lines = [G.making.pct + " percent done."]; v.back = "stopmaking"; I.push(btn("Stop", "stopmaking", null, true));
  } else if (G.page === "song") {
    var P = G.plan; v.title = s.title; v.lines = [SST.styleOf(P).name + ", " + CST.sayNote(P.key, "key") + " " + P.mode + ", " + time(P.secs) + ". Space plays and stops."]; if (G.S.keep) v.lines.push(trackOf(G, s) ? "This song is in My tracks." : "This song goes to My tracks."); G.part = clamp(G.part, 0, P.parts.length - 1);
    I.push(playBtn()); I.push({ t: "row", label: "Go to", items: [btn("From the start", "go:start"), btn("Back 10 seconds", "go:back"), btn("On 10 seconds", "go:on")] });
    I.push({ t: "zone", id: "parts", label: "Parts of the song. Enter plays from there", list: true, wrap: 1, cur: G.part, cells: P.parts.map(function (x) { var f = x.part === undefined ? null : s.parts[x.part].lines[0]; return { label: x.name + (f ? ". " + f : ""), text: x.name, sub: f || "" }; }) });
    I.push(btn("T. Another tune", "m:tune", "t")); I.push(btn("M. Change the style or the singer", "page:music", "m")); I.push(btn("L. Change the lyrics", "page:lyrics", "l")); I.push(btn("D. Download the song, a WAV file", "x:wav", "d")); I.push(btn("C. Copy the link to this song", "link:copy", "c")); I.push(btn("S. Other ways to save it", "page:save", "s")); I.push(btn("K. My tracks", "page:tracks", "k")); back();
  } else if (G.page === "save") {
    v.title = "Download " + s.title; v.lines = [G.plat.saveTo || "You choose where the file goes."]; if (G.saved) v.lines.push(G.saved); if ((SST.who(s.M.singer) || {}).kind === "neural") v.lines.push("When you share this song, write: Vocal: CHiAKi (DiffSinger).");
    I.push(btn("W. Download the song, a WAV file", "x:wav", "w", true)); I.push(btn("I. Download as MIDI, for music programs", "x:mid", "i")); I.push(btn("T. Download the lyrics as text", "x:txt", "t")); back(isReady(G) ? "page:song" : "page:home");
  } else if (G.page === "mine") {
    v.title = "My songs"; v.lines = [plural(G.songs.length, "song") + ". Up and Down to choose. Enter opens it."]; G.mine = clamp(G.mine, 0, Math.max(0, G.songs.length - 1)); var A = mineAt(G), m = A.l.length ? G.songs[G.mine] : null, many = A.l.length > PAGE; if (G.find) v.lines.push(A.l.length ? plural(A.l.length, "song") + " with " + G.find + "." : "No song with " + G.find + ".");
    if (m) { I.push({ t: "zone", id: "mine", label: "My songs", list: true, wrap: 1, cur: A.p - A.from, cells: A.l.slice(A.from, A.from + PAGE).map(function (i, k) { var x = G.songs[i]; return { label: x.title + (i === G.cur ? ", open now" : "") + ". " + SST.styleOf(x.M).name + ", " + plural(rows(x).length, "line") + (many ? ", " + (A.from + k + 1) + " of " + A.l.length : ""), text: x.title, sub: SST.styleOf(x.M).name, sel: i === G.cur }; }) }); I.push(btn("Open it", "o:open", null, true)); I.push(btn("C. Copy the link to it", "o:link", "c")); I.push(btn("Download it, a WAV file", "o:get")); I.push(btn("D. Make a second one like it", "o:double", "d")); I.push(btn(G.sure === G.mine ? "Yes, delete " + m.title : "Delete it", "o:delete")); } if (G.songs.length > 10 || G.find) { I.push({ t: "entry", id: "find", label: "Find a song. Type a word from its name or its lyrics", value: G.find, submit: "o:find" }); I.push(btn("Find", "o:find")); } if (G.find) I.push(btn("Show all songs", "o:all")); if (G.gone) I.push(btn("Bring back " + G.gone.s.title, "o:back")); I.push(btn("K. My tracks, " + G.tracks.length, "page:tracks", "k")); back();
  } else if (G.page === "settings") {
    var S = G.S; v.title = "Settings"; I.push(choose("What speaks", "set:talk", S.talk, [["auto", "Choose by itself"], ["reader", "My screen reader"], ["voice", G.plat.name === "android" ? "The phone's own voice" : "The computer's own voice"], ["off", "Nothing"]])); I.push(choose("How fast the voice is", "set:rate", S.rate, [[0.7, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.7, "Very fast"]])); I.push(choose("How loud", "set:volume", S.volume, [20, 40, 60, 80, 100].map(function (n) { return [n, String(n)]; })));
    [["duck", "F4. Make the music softer when something speaks"], ["ui", "Short sounds"]].concat(G.gate ? [] : [["keep", "Keep every finished song in My tracks"]], [["large", "Large text"], ["contrast", "High contrast"]]).forEach(function (x) { I.push({ t: "check", label: x[1], act: "set:" + x[0], value: S[x[0]] }); }); back();
  } else if (G.page === "help") { v.title = "Help"; HELP.forEach(function (h) { I.push({ t: "text", text: h[0] + ". " + h[1] }); }); I.push({ t: "text", text: NAME + " " + VERSION + ". Developers: Carol and Josh (jhdrummer3). Copyright (C) 2026 Carol and Josh (jhdrummer3). Free software, GNU AGPL version 3 or later. It only uses the internet when you ask Claude for help, or when you download Chiaki. The voice CHiAKi, version 1.8.3, is by the makers of chiaki.ch and has its own terms, which come with her. How words sound comes from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University." }); back(); }
  return v;
}
// ---- Any genre: a name that was typed
function genre(G, s, text) { text = genreName(text); if (text === s.M.genre) return; mark(G); s.M.genre = text; s.M.tempo = 0; s.M = music(s.M); changed(G); }
function heard(g) { var o = SSG.find(g); return (o.known ? o.name + ": " : "I do not know the genre " + g + ", so I made up a sound for it: ") + SSG.tell(o) + "." + (o.known ? "" : " Another name for it may come closer."); }
// ---- Buttons and lists
var NEEDS = { aichange: 1, lyrics: 1, all: 1, music: 1, save: 1, song: 1, line: 1, sing: 1, read: 1, gift: 1 }, ZONE = { lyrics: "lines", song: "parts", mine: "mine", tracks: "tracks" };
function act0(G, a, value, vals) {
  var p = a.split(":"), num = parseFloat(value), s = song(G); vals = vals || {};
  // These come by themselves, whatever page is open.
  if (a === "track:kept") { gotTrack(G, value); return; } if (a === "now:done") { blip(G, value ? "done" : "edge"); tell(G, value ? "Saved. " + plural(G.songs.length, "song") + " and " + plural(G.tracks.length, "track") + "." : "Sorry, your progress could not be saved. Is there room on this device?"); return; }
  if (G.entering && !/^(u:entered|quit)$/.test(a)) return; if (G.opening && !/^(track:opened|chiaki|ended|saved|store)/.test(a)) { G.opening = null; out(G, { unopen: true }); }
  if (!/^(o:delete|track:delete|u:drop)$/.test(a)) G.sure = null; if (vals.line !== undefined && G.page === "line") G.draft = vals.line;
  // Choosing something on the first page must not empty the boxes.
  if (G.page === "make") ["name", "thing", "hook"].forEach(function (k) { if (vals[k] !== undefined) G.want[k] = SSL.clean(vals[k], { name: 30, thing: 40, hook: 60 }[k]); });
  if (G.page === "ai" && vals.idea !== undefined) G.want.idea = longText(vals.idea); if (G.page === "aichange" && vals.wish !== undefined) G.wish = longText(vals.wish);
  // A genre in the box counts, also when another button is pressed. Choosing a style from the list empties the box.
  if (vals.genre !== undefined && G.page === "ai") { G.want.genre = genreName(vals.genre); save(G); } if (vals.genre !== undefined && G.page === "music" && s && a !== "m:style" && !/^(undo|quit)$/.test(a)) genre(G, s, vals.genre);
  if (G.asking && !/^(ai:got|ai:still|ai:lost|stopai|quit)$/.test(a)) return;
  if (G.rec && !/^(rec|me:(keep|away)|chiaki|quit)/.test(a)) return;
  if (G.making && !/^(progress|made|stopmaking|chiaki|quit)$/.test(p[0])) return;
  switch (p[0]) {
  case "page": if (NEEDS[p[1]] && !s) { tell(G, "There is no song yet. Make some lyrics first."); return; } if (p[1] === "song" && !isReady(G)) p[1] = "music"; if (p[1] === "account" || p[1] === "pass") { if (!person(G)) return; } if (p[1] === "newuser" && person(G)) return; if (G.playing && (G.trk || /^(make|write|mine|all|ai|aichange|tracks|newuser|links)$/.test(p[1]))) stop(G); G.saved = null; if (p[1] === "mine") { G.mine = Math.max(0, G.cur); G.find = ""; } if (p[1] === "tracks") G.track = Math.max(0, G.tracks.length - 1); if (p[1] === "aipaste") G.pasteFor = "new"; go(G, p[1]); if (ZONE[p[1]] && p[1] !== "song" && G.songs.length) if (p[1] !== "tracks" || G.tracks.length) focus(G, ZONE[p[1]]); return;
  case "rec": gotRec(G, value); return;
  case "me": if (p[1] === "keep" || p[1] === "away") stopRec(G, p[1] === "keep"); else mine(G, p[1], value); return;
  case "chiaki": chiaki(G, p[1], value); return;
  case "play": toggle(G); return;
  case "track": if (p[1] === "opened") opened(G, value); else tracks(G, p[1]); return;
  case "link": if (p[1] === "open") openLink(G, value || vals.link); else if (p[1] === "bad") tell(G, "Sorry, it could not be copied. This browser does not allow it.", true); else if (s) copyLink(G, s); return;
  case "u": user(G, p[1], value, vals); return;
  case "now": if (!G.gate) { save(G); out(G, { keepnow: true }); } return;
  case "resume": { var rs = G.resume; if (!rs) return; act0(G, "page:" + rs.page, undefined, {}); if (rs.page === "lyrics" && song(G)) { G.at = clamp(rs.at, 0, rows(song(G)).length - 1); focus(G, "lines"); } return; }
  case "go": if (p[1] === "start") need(G, ["play", 0]); else skip(G, p[1] === "back" ? -10 : 10); if (G.page !== "making") G.pv++; return;
  case "progress": if (G.making) { G.making.pct = num; G.pv++; } return;
  case "made": { var K = G.making; if (!K) return; G.making = null; if (!value) { go(G, K.from); tell(G, "Sorry, the song could not be made.", true); return; } if (K.then[0] === "sing") { G.rec = { mode: "sing", id: newId() }; go(G, "recording"); out(G, { rec: { id: G.rec.id, mode: "song" } }); return; } G.ready = K.stamp; finished(G, K.then); keepTrack(G); return; }
  case "stopmaking": { if (!G.making) return; var from = G.making.from; G.making = null; out(G, { unmake: true }); go(G, from); tell(G, "Stopped."); return; }
  case "ended": if (G.playing) { G.playing = false; G.pos = 0; G.pv++; } return;
  case "ai": if (p[1] === "got") gotAI(G, value); else if (p[1] === "still") { if (G.asking) tell(G, "Still " + (G.asking.kind === "pull" ? "downloading." : G.asking.kind === "check" ? "checking." : "writing.")); } else ai(G, p[1], value, vals); return;
  case "stopai": if (G.asking) { var f = G.asking.from; G.asking = null; out(G, { unai: true }); go(G, f); tell(G, "Stopped."); } return;
  case "undo": undo(G, "undo", "redo", "undo"); return; case "quit": out(G, { quit: true }); return;
  case "w": if (p[1] === "go") writeIt(G, vals); else if (p[1] === "genre") { var wg = G.want.genre; G.pv++; tell(G, wg ? heard(wg) : "Type the name of a genre first."); } else { if (p[1] === "style") { if (value === "own") return; G.want.genre = ""; } G.want[p[1]] = value; save(G); G.pv++; } return;
  case "t": takeText(G, vals, p[1] === "new"); return;
  case "cell": cell(G, p[1], num); return;
  case "l": lyric(G, p[1], value, vals); return;
  case "m": { if (p[1] === "singer" && !canSing(G.plat, value)) return; if (p[1] === "genre") { G.pv++; blip(G, s.M.genre ? "done" : "edge"); tell(G, s.M.genre ? heard(s.M.genre) + " P makes the song." : "Type the name of a genre first."); return; } if (value === "own") return; mark(G); var k = p[1]; if (k === "tune") { s.M.seed = newSeed(); changed(G); need(G, ["play", 0]); return; } if (k === "tune1") k = "tune"; s.M[k] = k === "harmony" || k === "tune" ? !!value : k === "style" || k === "singer" ? value : num; if (k === "style") { s.M.tempo = 0; s.M.genre = ""; } s.M = music(s.M); changed(G); return; }
  case "x": if (p[1] === "wav") need(G, ["save", "wav"]); else saveNow(G, p[1]); return;
  case "saved": G.saved = value; G.pv++; tell(G, value, true); return;
  case "store": if (p[1] === "lost") { tell(G, "Your songs cannot be opened now. Close the app and open it again. What you make now is not kept, so nothing happens to your songs.", true); } else tell(G, "This device has no more room to keep your songs. Make some room, then change something, and it is tried again.", true); return;
  case "o": { if (p[1] === "find" || p[1] === "all") { G.find = p[1] === "find" ? SSL.clean(vals.find, 60) : ""; G.sure = null; var F = mineAt(G); if (G.find && F.l.length) G.mine = F.l[0]; G.pv++; if (F.l.length) focus(G, "mine"); tell(G, !G.find ? "All " + plural(G.songs.length, "song") + "." : F.l.length ? plural(F.l.length, "song") + " with " + G.find + "." : "No song with " + G.find + "."); return; }
    var was = mineAt(G), i = G.mine, m = was.l.length ? G.songs[i] : null;
    if (p[1] === "back") { if (!G.gone) return; G.find = ""; G.songs.splice(G.gone.i, 0, G.gone.s); G.cur = G.mine = G.gone.i; G.gone = null; G.undo = []; G.redo = []; save(G); G.pv++; focus(G, "mine"); return; } if (!m) return;
    if (p[1] === "open") opens(G, i); else if (p[1] === "link") copyLink(G, m); else if (p[1] === "get") { if (i !== G.cur) { stop(G); G.cur = i; G.at = 0; G.pos = 0; G.undo = []; G.redo = []; save(G); G.pv++; } need(G, ["save", "wav"]); } else if (p[1] === "double") { if (add(G, clone(m))) { G.find = ""; G.mine = G.cur; G.pv++; focus(G, "mine"); } }
    else if (p[1] === "delete") { if (G.sure !== i) { G.sure = i; G.pv++; tell(G, "Press the button again to delete " + m.title + "."); return; } G.sure = null; stop(G); G.songs.splice(i, 1); if (G.find) { var now = mineAt(G).l; if (now.length) G.mine = now[Math.min(was.p, now.length - 1)]; } G.gone = { s: m, i: i }; G.cur = clamp(G.cur > i ? G.cur - 1 : G.cur, G.songs.length ? 0 : -1, G.songs.length - 1); G.undo = []; G.redo = []; G.at = 0; save(G); G.pv++; blip(G, "gone"); if (mineAt(G).l.length) focus(G, "mine"); tell(G, "Deleted " + m.title + ". The button Bring back undoes it."); } return; }
  case "set": { var q = p[1]; if (!(q in DEFAULTS)) return; if (q === "aiModel") value = one(SSA.MODELS, value, DEFAULTS.aiModel); if (q === "guide") value = one(GUIDES, value, "voice"); if (q === "ai" && !(value === "claude" || value === "local" && G.plat.local)) value = "off"; G.S[q] = typeof DEFAULTS[q] === "number" ? num : typeof DEFAULTS[q] === "boolean" ? !!value : value; save(G); G.pv++; if (q === "volume") out(G, { volume: true }); return; }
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
  case "hear": { var t = String(vals.line || "").slice(0, 160); if (!SSW.split(t).length) { tell(G, "Type some words first."); return; } if (G.playing) stop(G); var M = clone(s.M); if (!SSV.BY[M.singer]) M.singer = (SST.who(M.singer, M.mid) || {}).back || "woman"; M.harmony = false; var P = SST.compose({ title: "", parts: [{ t: s.parts[spot(G)[0]].t, lines: [t] }] }, M), from = P.parts[1].at - 1; P.ev = P.ev.filter(function (e) { return e.p === "chord" && e.t >= from; }); [P.ev, P.lines].forEach(function (l) { l.forEach(function (e) { e.t -= from; }); }); P.voc.forEach(function (v) { v.notes.forEach(function (n) { n.t -= from; }); }); P.secs -= from * 60 / P.tempo; P.mix.band = 40; out(G, { once: P }); return; }
  case "kind": { var pi = spot(G)[0]; if (!SSL.PARTS[value] || s.parts[pi].t === value) return; mark(G); s.parts[pi].t = value; changed(G); return; }
  }
}
// A line was clicked or touched.
function cell(G, zone, i) {
  if (zone === "lines") { var same = G.at === i; G.at = i; focus(G, "lines"); if (same) { lyric(G, "edit"); G.focus = null; } } else if (zone === "reads") { G.readAt = i; mine(G, "one"); } else if (zone === "ideas") { G.idea = i; G.draft = lineIdeas(G)[i]; G.pv++; focus(G, "ideas"); tell(G, "It is in the box. Press Keep it, or change it first."); }
  else if (zone === "parts") { G.part = i; focus(G, "parts"); need(G, ["play", Math.max(0, SST.secOf(G.plan, G.plan.parts[i].at) - 0.6)]); } else if (zone === "mine") { landed(G, zone, i); focus(G, "mine"); G.pv++; } else if (zone === "tracks") { landed(G, zone, i); focus(G, "tracks"); tracks(G, "enter"); }
}
// ---- Keys. zone: which list the person is in, or null. Gives back null when the key does nothing here.
function zoneKey(G, zone, k) {
  var get = { lines: ["at", function () { return rows(song(G)).length; }], ideas: ["idea", function () { return lineIdeas(G).length; }], reads: ["readAt", function () { return lines(song(G)).length; }], parts: ["part", function () { return G.plan.parts.length; }], mine: ["mine", function () { return A.l.length; }], tracks: ["track", function () { return G.tracks.length; }] }[zone], A = zone === "mine" ? mineAt(G) : null; if (!get) return false;
  var n = get[1](), i = A ? A.p : G[get[0]], t = { up: i - 1, left: i - 1, down: i + 1, right: i + 1, home: 0, end: n - 1, pageup: Math.max(0, i - 8), pagedown: Math.min(n - 1, i + 8) }[k];
  if (t !== undefined) { focus(G, zone); if (t < 0 || t >= n) { blip(G, "edge"); return true; } G[get[0]] = A ? A.l[t] : t; if (zone === "mine" || zone === "tracks") { G.sure = null; G.pv++; } return true; }
  if (k === "enter") { if (zone === "lines") lyric(G, "edit"); else if (zone === "mine") act0(G, "o:open"); else if (zone === "tracks") act0(G, "track:enter"); else cell(G, zone, i); return true; }
  if (zone === "lines") { var a = { "ctrl+up": "up", "ctrl+down": "down", "delete": "remove", n: "other", a: "add" }[k]; if (a) { lyric(G, a); return true; } }
  if (zone === "mine" && k === "delete") { act0(G, "o:delete"); return true; } if (zone === "tracks" && k === "delete") { act0(G, "track:delete"); return true; } return false;
}
function key0(G, k, zone, vals) {
  var v = view(G), S = G.S; if (zone && !v.items.some(function (i) { return i.t === "zone" && i.id === zone; })) zone = null;
  if (G.entering) return true; if (k === "ctrl+s") { if (!G.gate) act0(G, "now:save"); return true; }
  if (G.asking) { if (k === "escape") { act0(G, "stopai"); return true; } return false; }
  if (G.rec) { if (k === "escape") { act0(G, "me:away"); return true; } return false; }
  if (G.making) { if (k === "escape") { act0(G, "stopmaking"); return true; } return false; }
  if (zone && zoneKey(G, zone, k)) return true;
  if (k === "escape") { if (v.back) act0(G, v.back, undefined, vals); else if (G.playing) { stop(G); G.pv++; } else return false; return true; }
  if (k === "f1") { act0(G, "page:help"); return true; }
  if (k === "f2") { var o = ["auto", "reader", "voice", "off"]; S.talk = o[(o.indexOf(S.talk) + 1) % 4]; save(G); G.pv++; out(G, { say: { auto: "What speaks: chosen by itself.", reader: "Your screen reader speaks.", voice: "The computer's own voice speaks.", off: "Nothing speaks." }[S.talk], force: true }); return true; }
  if (k === "f4") { S.duck = !S.duck; save(G); G.pv++; tell(G, "Softer music when something speaks: " + (S.duck ? "on." : "off.")); return true; }
  if (k === "ctrl+z") { undo(G, "undo", "redo", "undo"); return true; } if (k === "ctrl+y" || k === "ctrl+shift+z") { undo(G, "redo", "undo", "do again"); return true; }
  if (k === "ctrl+c" && G.page === "lyrics") { lyric(G, "copy"); return true; }
  for (var i = 0; i < v.items.length; i++) if (v.items[i].key === k) { act0(G, v.items[i].act, undefined, vals); return true; }
  if (k === "space" || (k === "p" && song(G))) { act0(G, "play", undefined, vals); return true; } if (k === "," || k === ".") { skip(G, k === "," ? -10 : 10); return true; } if (k === "w") { tell(G, where(G)); return true; }
  return false;
}
function run(G, f) { G.ev = []; var r = f(), ev = G.ev; G.ev = []; if (G.page === "lyrics" && G.place) G.place.at = G.at; return r === false ? null : ev; }
function start(G) { return run(G, function () { if (G.gate) { tell(G, "Welcome to Melody Sparkler. Choose your name, and sign in."); return; }
  // Only when the songs were read: a save that could not be opened must not empty the recordings and the tracks.
  if (!G.first) { out(G, { recs: recs(G) }); out(G, { tracks: G.tracks.map(function (t) { return t.id; }) }); if (person(G) || G.resume) tell(G, "Welcome back" + (person(G) ? ", " + person(G).name : "") + "." + tellResume(G)); }
  if (G.first) tell(G, "Welcome to Melody Sparkler. First you make the lyrics, and then the app adds the music and sings your song. The first button makes lyrics for you. F1 is help."); }); }
function act(G, a, value, vals) { return run(G, function () { act0(G, a, value, vals); }) || []; }
function key(G, k, zone, vals) { return run(G, function () { return key0(G, k, zone, vals); }); }
// The window asks which list must be focused, once.
function takeFocus(G) { var f = G.focus; G.focus = null; return f; }
function zoneCur(G, id) { if (id === "mine") { var A = mineAt(G); return A.p - A.from; } if (id === "tracks") return G.track % PAGE; return { lines: G.at, ideas: G.idea, reads: G.readAt, parts: G.part }[id] || 0; }
// Tab or a screen reader went to another line by itself: follow it.
function landed(G, zone, i) { if (zone === "tracks") { i += Math.floor(G.track / PAGE) * PAGE; if (i >= 0 && i < G.tracks.length) G.track = i; return; } if (zone === "mine") { var A = mineAt(G); if (i >= 0 && A.from + i < A.l.length) G.mine = A.l[A.from + i]; return; } var f = { lines: "at", ideas: "idea", reads: "readAt", parts: "part" }[zone]; if (f && i >= 0) G[f] = i; }
// Which line of the list is heard now, or -1.
function nowAt(G, zone, sec) { if (!G.playing || !G.plan || !isReady(G)) return -1; if (zone === "parts") return SST.partAt(G.plan, sec); if (zone !== "lines") return -1; var l = SST.lineAt(G.plan, sec); return l ? rows(song(G)).findIndex(function (r) { return r[0] === l.part && r[1] === l.line; }) : -1; }
return { VERSION: VERSION, NAME: NAME, newApp: newApp, start: start, view: view, act: act, key: key, takeFocus: takeFocus, zoneCur: zoneCur, landed: landed, nowAt: nowAt, song: song, rows: rows, isReady: isReady, recs: recs, link: link, unlink: unlink, slotOf: slotOf };
})();
if (typeof module !== "undefined") module.exports = SS;
