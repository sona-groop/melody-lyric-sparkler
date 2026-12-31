// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler: notes, keys, chords, their names, and reading chords that are typed or pasted.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var CST = (function () {
"use strict";
var SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"], FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"], MIX = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"], KEYNAME = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
var mod = function (n, m) { return ((n % m) + m) % m; };
// id, how it is written, how it is said, its notes above the root.
var KINDS = [
  ["maj", "", "major", [0, 4, 7]], ["min", "m", "minor", [0, 3, 7]], ["7", "7", "7", [0, 4, 7, 10]], ["maj7", "maj7", "major 7", [0, 4, 7, 11]], ["m7", "m7", "minor 7", [0, 3, 7, 10]],
  ["sus2", "sus2", "suspended 2", [0, 2, 7]], ["sus4", "sus4", "suspended 4", [0, 5, 7]], ["7sus4", "7sus4", "7 suspended 4", [0, 5, 7, 10]],
  ["5", "5", "power chord", [0, 7]], ["dim", "dim", "diminished", [0, 3, 6]], ["aug", "aug", "augmented", [0, 4, 8]],
  ["6", "6", "6", [0, 4, 7, 9]], ["m6", "m6", "minor 6", [0, 3, 7, 9]], ["add9", "add9", "add 9", [0, 4, 7, 14]], ["madd9", "madd9", "minor add 9", [0, 3, 7, 14]],
  ["9", "9", "9", [0, 4, 7, 10, 14]], ["maj9", "maj9", "major 9", [0, 4, 7, 11, 14]], ["m9", "m9", "minor 9", [0, 3, 7, 10, 14]], ["11", "11", "11", [0, 7, 10, 14, 17]], ["13", "13", "13", [0, 4, 10, 14, 21]],
  ["m7b5", "m7b5", "half diminished", [0, 3, 6, 10]], ["dim7", "dim7", "diminished 7", [0, 3, 6, 9]], ["mmaj7", "mMaj7", "minor, major 7", [0, 3, 7, 11]],
  ["7b9", "7b9", "7 flat 9", [0, 4, 7, 10, 13]], ["7#9", "7#9", "7 sharp 9", [0, 4, 7, 10, 15]], ["7#5", "7#5", "7 sharp 5", [0, 4, 8, 10]]
].map(function (k) { return { id: k[0], sym: k[1], say: k[2], iv: k[3] }; });
var KIND = {}; KINDS.forEach(function (k) { KIND[k.id] = k; });
var MODES = { major: { say: "major", s: [0, 2, 4, 5, 7, 9, 11] }, minor: { say: "minor", s: [0, 2, 3, 5, 7, 8, 10] }, dorian: { say: "Dorian", s: [0, 2, 3, 5, 7, 9, 10] }, mixolydian: { say: "Mixolydian", s: [0, 2, 4, 5, 7, 9, 10] } };
// How notes are written in this key: true is with flats, false with sharps, "mix" is the usual names. Counted from the major key with the same notes.
function flats(key, mode) { var maj = mod(key - { major: 0, minor: -3, dorian: 2, mixolydian: 7 }[mode || "major"], 12); return maj === 0 || maj === 7 ? "mix" : [5, 10, 3, 8, 1].indexOf(maj) >= 0; }
function noteName(pc, fl) { return (fl === "mix" ? MIX : fl === "key" ? KEYNAME : fl ? FLAT : SHARP)[mod(pc, 12)]; }
function sayNote(pc, fl) { return noteName(pc, fl).replace("#", " sharp").replace("b", " flat"); }
function keySay(L) { return sayNote(L.key, flats(L.key, L.mode)) + " " + MODES[L.mode].say; }
// The seven chords that belong in a key, and an eighth: the strong 5 with a 7 in it.
function inKey(key, mode, sevenths) {
  var s = MODES[mode].s, out = [];
  for (var d = 0; d < 7; d++) {
    var r = s[d], iv = [2, 4, 6].map(function (k) { return mod(s[(d + k) % 7] - r, 12); }), three = iv[0] + "," + iv[1], seven = three + "," + iv[2];
    var t = { "4,7": "maj", "3,7": "min", "3,6": "dim", "4,8": "aug" }[three], t7 = { "4,7,11": "maj7", "4,7,10": "7", "3,7,10": "m7", "3,6,10": "m7b5" }[seven];
    out.push({ root: mod(key + r, 12), kind: sevenths ? t7 : t, deg: d + 1 });
  }
  out.push({ root: mod(key + 7, 12), kind: "7", deg: 5 });
  return out;
}
function chord(root, kind, beats) { return { root: mod(root, 12), kind: kind || "maj", inv: -1, bass: null, beats: beats || 4, notes: null }; }
// What the notes someone picked are called. Tries the lowest note as the root first.
function detect(notes) {
  var pcs = notes.map(function (n) { return mod(n, 12); }).filter(function (p, i, a) { return a.indexOf(p) === i; });
  if (pcs.length < 2) return null;
  var low = mod(Math.min.apply(null, notes), 12), roots = [low].concat(pcs.filter(function (p) { return p !== low; }));
  for (var i = 0; i < roots.length; i++) for (var k = 0; k < KINDS.length; k++) {
    var want = KINDS[k].iv.map(function (x) { return mod(roots[i] + x, 12); });
    if (want.length === pcs.length && want.every(function (p) { return pcs.indexOf(p) >= 0; })) return { root: roots[i], kind: KINDS[k].id, bass: roots[i] === low ? null : low };
  }
  return null;
}
// Inside a chord every note has its own letter: C minor has E flat, and E major has G sharp.
var LETTER = { 0: 0, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6, 13: 1, 14: 1, 15: 1, 17: 3, 21: 5 };
function spell(c, pc, fl) {
  var k = c && c.kind && KIND[c.kind], i, r, iv, off;
  if (k) for (i = 0; i < k.iv.length; i++) if (mod(c.root + k.iv[i] - pc, 12) === 0) { r = noteName(c.root, fl); iv = "CDEFGAB"[("CDEFGAB".indexOf(r[0]) + LETTER[k.iv[i]]) % 7]; off = mod(pc - { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[iv] + 6, 12) - 6; if (Math.abs(off) < 2) return iv + (off > 0 ? " sharp" : off < 0 ? " flat" : ""); }
  return sayNote(pc, fl);
}
function noteList(notes, fl, c) { return notes.map(function (n) { return spell(c, mod(n, 12), fl); }).join(", "); }
function sym(c, fl) {
  if (!c.kind) return "{" + c.notes.join(",") + "}";
  return noteName(c.root, fl) + KIND[c.kind].sym + (c.bass != null && c.bass !== c.root ? "/" + noteName(c.bass, fl) : "");
}
function say(c, fl) {
  if (!c.kind) return "your own chord, " + noteList(c.notes, fl);
  return sayNote(c.root, fl) + " " + KIND[c.kind].say + (c.bass != null && c.bass !== c.root ? " over " + sayNote(c.bass, fl) : "");
}
// The place of a chord in the key, as a number: "6", "flat 7".
function degree(c, L) {
  if (!c.kind) return "";
  var up = mod(c.root - L.key, 12), i = MODES[L.mode].s.indexOf(up); if (i >= 0) return String(i + 1);
  return ["1", "flat 2", "2", "flat 3", "3", "4", "sharp 4", "5", "flat 6", "6", "flat 7", "7"][up];
}
// The notes to play, as piano key numbers (60 is middle C). inv: -1 is smooth, which stays near the chord before.
function voicing(c, before) {
  if (c.notes) return c.notes.slice();
  var iv = KIND[c.kind].iv, base = 48 + c.root + (c.root < 5 ? 12 : 0);
  var turn = function (n) { var v = iv.map(function (x) { return base + x; }); for (var i = 0; i < n; i++) { v.sort(function (a, b) { return a - b; }); v.push(v.shift() + 12); } return v.sort(function (a, b) { return a - b; }); };
  if (c.inv >= 0) return turn(Math.min(c.inv, iv.length - 1));
  if (!before || !before.length) return turn(0);
  var mid = function (v) { return v.reduce(function (a, b) { return a + b; }, 0) / v.length; }, best = null, cost = 1e9, m = mid(before);
  for (var n = 0; n < iv.length; n++) for (var o = -12; o <= 12; o += 12) {
    var v = turn(n).map(function (x) { return x + o; }); if (v[0] < 48 || v[v.length - 1] > 86) continue;
    var far = 0; v.forEach(function (x) { far += Math.min.apply(null, before.map(function (y) { return Math.abs(x - y); })); });
    far += Math.abs(mid(v) - m) * 0.5 + Math.abs(mid(v) - 62) * 0.25;
    if (far < cost) { cost = far; best = v; }
  }
  return best || turn(0);
}
function bassOf(c) { var pc = c.bass !== null && c.bass !== undefined ? c.bass : c.kind ? c.root : mod(Math.min.apply(null, c.notes), 12); return 36 + pc - (pc > 7 ? 12 : 0); }
function move(c, by) { var d = JSON.parse(JSON.stringify(c)); if (d.kind) d.root = mod(d.root + by, 12); if (d.bass !== null) d.bass = mod(d.bass + by, 12); if (d.notes) { d.notes = d.notes.map(function (n) { return n + by; }); if (d.notes[0] < 36 || d.notes[d.notes.length - 1] > 95) d.notes = d.notes.map(function (n) { return n - (by > 0 ? 12 : -12); }); } return d; }
// ---- Reading chords in text: "C Am7 F/A G7:2". The number after a colon is how many beats.
var ALIAS = { "": "maj", M: "maj", maj: "maj", major: "maj", m: "min", min: "min", minor: "min", "-": "min", M7: "maj7", Maj7: "maj7", "Δ": "maj7", "Δ7": "maj7", min7: "m7", "-7": "m7", sus: "sus4", "°": "dim", o: "dim", "+": "aug", "°7": "dim7", o7: "dim7", "ø": "m7b5", "ø7": "m7b5", "min7b5": "m7b5", "-7b5": "m7b5", M9: "maj9", min9: "m9", "2": "sus2", min6: "m6", mM7: "mmaj7", "m(maj7)": "mmaj7", "+7": "7#5", aug7: "7#5", dom7: "7", "add2": "add9" };
KINDS.forEach(function (k) { ALIAS[k.sym] = k.id; });
var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function pcOf(s) { return mod(PC[s[0].toUpperCase()] + (s[1] === "#" || s[1] === "♯" ? 1 : s[1] === "b" || s[1] === "♭" ? -1 : 0), 12); }
function readOne(w, beats) {
  var b = /^(.*?):(\d{1,2})$/.exec(w); if (b) { w = b[1]; beats = Math.max(1, Math.min(16, parseInt(b[2], 10))); }
  var own = /^\{([\d,]+)\}$/.exec(w);
  if (own) {
    var ns = own[1].split(",").map(Number).filter(function (n, i, a) { return n >= 36 && n <= 95 && a.indexOf(n) === i; }).sort(function (x, y) { return x - y; }).slice(0, 10); if (!ns.length) return null;
    var c0 = chord(0, "maj", beats), f = detect(ns); c0.notes = ns; c0.kind = f ? f.kind : null; c0.root = f ? f.root : mod(ns[0], 12); c0.bass = f ? f.bass : null; return c0;
  }
  var m = /^([A-Ga-g][#b♯♭]?)([^/]*)(?:\/([A-Ga-g][#b♯♭]?))?$/.exec(w); if (!m) return null;
  var kind = Object.prototype.hasOwnProperty.call(ALIAS, m[2]) ? ALIAS[m[2]] : null; if (!kind) return null;
  var c = chord(pcOf(m[1]), kind, beats); if (m[3] && pcOf(m[3]) !== c.root) c.bass = pcOf(m[3]); return c;
}
// Returns the chords, and the words it could not read.
function read(text, beats) {
  var out = { chords: [], bad: [], key: null, mode: null, tempo: null }, head = /^Melody Lyric Sparkler loop: .*?key ([A-G][#b]?) (major|minor|dorian|mixolydian), tempo (\d+)\.\s*/.exec(String(text));
  if (head) { out.key = pcOf(head[1]); out.mode = head[2]; out.tempo = parseInt(head[3], 10); text = String(text).slice(head[0].length); }
  // Commas part the chords, except between the notes of your own chord.
  String(text).replace(/,(?![^{]*\})/g, " ").split(/[\s|;]+/).forEach(function (w) { if (!w || w === "-" || w === "–") return; var c = readOne(w, beats || 4); if (c) out.chords.push(c); else out.bad.push(w); });
  return out;
}
function write(chords, L) { var fl = flats(L.key, L.mode); return chords.map(function (c) { return sym(c, fl) + (c.beats === 4 ? "" : ":" + c.beats); }).join(" "); }
function writeLoop(L, chords) { return "Melody Lyric Sparkler loop: " + L.name.replace(/[,.\n]/g, " ") + ", key " + noteName(L.key, flats(L.key, L.mode)) + " " + L.mode + ", tempo " + L.tempo + ". " + write(chords || L.chords, L); }
// Ready-made loops are kept as numbers ("I V vi IV", "ii7:2"), so they fit in every key.
function roman(text, key, beats) {
  return text.split(" ").map(function (w) {
    var m = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([^:]*)(?::(\d+))?$/.exec(w); if (!m) throw new Error("bad numeral " + w);
    var up = [0, 2, 4, 5, 7, 9, 11][["I", "II", "III", "IV", "V", "VI", "VII"].indexOf(m[2].toUpperCase())] + (m[1] === "b" ? -1 : m[1] === "#" ? 1 : 0), low = m[2] === m[2].toLowerCase();
    var kind = low ? { "": "min", "5": "5", "7": "m7", "6": "m6", "9": "m9", "o": "dim", "o7": "dim7", "h7": "m7b5" }[m[3]] : ALIAS[m[3]]; if (!kind) throw new Error("bad kind " + w);
    return chord(key + up, kind, m[4] ? parseInt(m[4], 10) : beats || 4);
  });
}
return { mod: mod, KINDS: KINDS, KIND: KIND, MODES: MODES, flats: flats, noteName: noteName, sayNote: sayNote, keySay: keySay, inKey: inKey, chord: chord, detect: detect, noteList: noteList, spell: spell, sym: sym, say: say, degree: degree, voicing: voicing, bassOf: bassOf, move: move, read: read, write: write, writeLoop: writeLoop, roman: roman };
})();
if (typeof module !== "undefined") module.exports = CST;
