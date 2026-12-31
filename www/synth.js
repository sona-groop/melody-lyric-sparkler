// SPDX-License-Identifier: AGPL-3.0-or-later
// Song Shaker: the band. Instruments, bass and drums, WAV files and MIDI files. No recordings are used.
// Shared with Chord Snap. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var CSY = (function () {
"use strict";
var RATE = 48000, TAU = Math.PI * 2, seed = 1;
function noise() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; }
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
var INSTRUMENTS = [["piano", "Piano"], ["epiano", "Electric piano"], ["guitar", "Guitar"], ["organ", "Organ"], ["strings", "Strings"], ["pad", "Soft pad"], ["bells", "Bells"]];
// Adds a fading sine wave. A turning pair of numbers makes it, which is much faster than Math.sin.
function sine(out, f, amp, fade, attack, phase) {
  if (f > RATE * 0.45) return;
  var w = TAU * f / RATE, c = Math.cos(w), s = Math.sin(w), x = Math.cos(phase || 0), y = Math.sin(phase || 0), k = fade ? Math.exp(-1 / (fade * RATE)) : 1, e = amp, a = Math.max(1, (attack || 0.002) * RATE), n = out.length;
  for (var i = 0; i < n; i++) { var t = x * c - y * s; y = x * s + y * c; x = t; out[i] += y * (i < a ? e * i / a : e); e *= k; if (e < 1e-5) break; }
}
function lowpass(b, f) { var k = 1 - Math.exp(-TAU * f / RATE), v = 0; for (var i = 0; i < b.length; i++) { v += (b[i] - v) * k; b[i] = v; } return b; }
function highpass(b, f) { var k = 1 - Math.exp(-TAU * f / RATE), v = 0; for (var i = 0; i < b.length; i++) { v += (b[i] - v) * k; b[i] -= v; } return b; }
var MAKE = {
  piano: function (n, len) {
    var b = new Float32Array(len), f = hz(n), long = 2.6 * Math.pow(2, (60 - n) / 24), B = 0.0004;
    for (var p = 1; p <= 9; p++) { var g = [0, 1, 0.55, 0.32, 0.2, 0.13, 0.08, 0.05, 0.035, 0.025][p], pf = f * p * Math.sqrt(1 + B * p * p); sine(b, pf * 0.9997, g * 0.5, long / Math.pow(p, 0.8), 0.003, p); sine(b, pf * 1.0004, g * 0.5, long * 0.7 / Math.pow(p, 0.8), 0.003, p * 2); }
    var h = new Float32Array(Math.min(len, 1400)); for (var i = 0; i < h.length; i++) h[i] = noise() * Math.exp(-i / 220) * 0.12; lowpass(h, 1800); for (i = 0; i < h.length; i++) b[i] += h[i];
    return b;
  },
  epiano: function (n, len) {
    var b = new Float32Array(len), w = TAU * hz(n) / RATE, d = 1.9 * Math.pow(2, (60 - n) / 30);
    for (var i = 0; i < len; i++) { var t = i / RATE, m = Math.sin(w * i) * 1.3 * Math.exp(-t * 2.2) + Math.sin(w * 14 * i) * 0.18 * Math.exp(-t * 14); b[i] = Math.sin(w * i + m) * Math.exp(-t / d) * Math.min(1, i / 90) * (1 + 0.12 * Math.sin(TAU * 4.6 * t)); }
    return b;
  },
  // A plucked string: a burst of noise going round in a short circle, getting softer.
  guitar: function (n, len) {
    var b = new Float32Array(len), per = RATE / hz(n) - 0.5, N = Math.floor(per), fr = per - N, ring = new Float32Array(N + 1), i, v = 0;
    for (i = 0; i <= N; i++) { v += (noise() - v) * 0.55; ring[i] = v; }
    var pick = Math.max(1, Math.floor(N * 0.17)), src = ring.slice(); for (i = 0; i <= N; i++) ring[i] = src[i] - 0.7 * src[(i + N + 1 - pick) % (N + 1)];
    var p = 0, keep = Math.pow(0.001, 1 / (hz(n) * 4.2 * Math.pow(2, (60 - n) / 36))), last = 0;
    for (i = 0; i < len; i++) { var a = ring[p], c = ring[p + 1 > N ? 0 : p + 1], y = a + (c - a) * (1 - fr); var o = (y + last) * 0.5 * keep; last = y; ring[p] = o; p = p + 1 > N ? 0 : p + 1; b[i] = y * 1.5; }
    return highpass(b, 70);
  },
  organ: function (n, len) { var b = new Float32Array(len), f = hz(n); [[0.5, 0.35], [1, 0.8], [1.4983, 0.25], [2, 0.5], [3, 0.22], [4, 0.2], [6, 0.06], [8, 0.08]].forEach(function (p, i) { sine(b, f * p[0], p[1] * 0.45, 0, 0.006, i); }); for (var i = 0; i < len; i++) b[i] *= 1 + 0.1 * Math.sin(TAU * 5.8 * i / RATE); return b; },
  strings: function (n, len) { return saws(n, len, [0.994, 0.998, 1.003, 1.007], 2600, 0.14); },
  pad: function (n, len) { return saws(n, len, [0.996, 1, 1.004], 900, 0.3); },
  bells: function (n, len) { var b = new Float32Array(len), f = hz(n + 12); [[1, 0.6, 1.8], [2.76, 0.3, 0.8], [5.4, 0.16, 0.35], [0.5, 0.25, 2.2]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.001, i); }); return b; },
  flute: function (n, len) { var b = new Float32Array(len), f = hz(n), p = 0, v = 0; for (var i = 0; i < len; i++) { var t = i / RATE; p += TAU * f * (1 + 0.004 * Math.min(1, t * 2) * Math.sin(TAU * 5.1 * t)) / RATE; v += (noise() - v) * 0.12; b[i] = (Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.09 * Math.sin(3 * p) + v * 0.35) * 0.7 * Math.min(1, t / 0.05); } return b; },
  bass: function (n, len) { var b = new Float32Array(len), f = hz(n); [1, 0.6, 0.3, 0.14, 0.07].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.75, 1.5 / (i + 1), 0.006, 0); }); for (var i = 0; i < Math.min(len, 900); i++) b[i] += noise() * 0.1 * Math.exp(-i / 160); return b; }
};
function saws(n, len, tune, cut, attack) {
  var b = new Float32Array(len), f = hz(n);
  tune.forEach(function (d, k) { var p = (k * 0.37) % 1, st = f * d / RATE; for (var i = 0; i < len; i++) { p += st; if (p >= 1) p -= 1; var v = 2 * p - 1; if (p < st) v -= (function (x) { return x + x - x * x - 1; })(p / st); else if (p > 1 - st) v -= (function (x) { return x * x + x + x + 1; })((p - 1) / st); b[i] += v * 0.3; } });
  lowpass(b, cut); lowpass(b, cut * 1.6); var a = attack * RATE; for (var i = 0; i < Math.min(len, a); i++) b[i] *= i / a; return b;
}
// How loud each instrument is, so that they match.
var LEVEL = { piano: 0.2, epiano: 0.2, guitar: 0.27, organ: 0.12, strings: 0.2, pad: 0.36, bells: 0.17, flute: 0.2, bass: 0.36 };
var DRUM = {
  kick: function () { var b = new Float32Array(RATE * 0.35), p = 0; for (var i = 0; i < b.length; i++) { var t = i / RATE; p += TAU * (48 + 110 * Math.exp(-t * 38)) / RATE; b[i] = Math.sin(p) * Math.exp(-t * 11) * 0.95 + noise() * 0.25 * Math.exp(-t * 400); } return b; },
  snare: function () { var b = new Float32Array(RATE * 0.25); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 19) * 0.55; highpass(b, 900); sine(b, 188, 0.4, 0.05); sine(b, 331, 0.22, 0.035); return b; },
  ghost: function () { var b = new Float32Array(RATE * 0.12); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 34) * 0.18; highpass(b, 900); sine(b, 190, 0.08, 0.03); return b; },
  rim: function () { var b = new Float32Array(RATE * 0.08); sine(b, 1720, 0.4, 0.012, 0.0003); sine(b, 820, 0.35, 0.016, 0.0003); return b; },
  hat: function () { var b = new Float32Array(RATE * 0.07); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 75) * 0.42; return highpass(highpass(b, 7000), 5000); },
  open: function () { var b = new Float32Array(RATE * 0.35); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 11) * 0.36; return highpass(highpass(b, 7000), 5000); },
  ride: function () { var b = new Float32Array(RATE * 0.7); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 9) * 0.1; highpass(b, 6000); [3140, 4270, 5330, 6710].forEach(function (f, i) { sine(b, f, 0.06, 0.3, 0.0005, i); }); return b; },
  shaker: function () { var b = new Float32Array(RATE * 0.09); for (var i = 0; i < b.length; i++) { var k = i / b.length; b[i] = noise() * Math.sin(Math.PI * Math.sqrt(k)) * 0.26; } return highpass(b, 6000); },
  clap: function () { var b = new Float32Array(RATE * 0.22); for (var i = 0; i < b.length; i++) { var t = i / RATE, e = t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 26); b[i] = noise() * e * 0.5; } return lowpass(highpass(b, 900), 6000); },
  crash: function () { var b = new Float32Array(RATE * 1.8); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 2.6) * 0.3; highpass(highpass(b, 4200), 3000); [2130, 3370, 4710, 5930].forEach(function (f, i) { sine(b, f, 0.03, 0.5, 0.0005, i); }); return b; },
  tom: function () { var b = new Float32Array(RATE * 0.3), p = 0; for (var i = 0; i < b.length; i++) { var t = i / RATE; p += TAU * (105 + 60 * Math.exp(-t * 22)) / RATE; b[i] = Math.sin(p) * Math.exp(-t * 12) * 0.7 + noise() * 0.12 * Math.exp(-t * 200); } return b; },
  tick: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1050, 0.5, 0.012, 0.0004); return b; },
  tock: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1580, 0.6, 0.014, 0.0004); return b; }
};
var PAN = { kick: 0, snare: 0.05, ghost: 0.05, rim: 0.2, hat: 0.3, open: 0.3, ride: -0.35, shaker: -0.3, clap: 0, crash: 0.25, tom: -0.2, tick: 0, tock: 0 }, GM = { kick: 36, snare: 38, ghost: 38, rim: 37, hat: 42, open: 46, ride: 51, shaker: 70, clap: 39, crash: 49, tom: 45, tick: 77, tock: 76 };
// Beats: one letter for every sixteenth note (x normal, o soft, X strong). steps: how many make one bar.
var BEATS = [
  { id: "none", name: "No drums" },
  { id: "click", name: "Metronome", steps: 0 },
  { id: "rock", name: "Rock", hat: "x.x.x.x.x.x.x.x.", snare: "....X.......X...", kick: "X.......X.x....." },
  { id: "pop", name: "Pop, four on the floor", hat: "..x...x...x...x.", shaker: "o.o.o.o.o.o.o.o.", clap: "....X.......X...", kick: "X...X...X...X..." },
  { id: "ballad", name: "Slow ballad", ride: "x...x...x...x...", rim: "........X.......", kick: "X.........o....." },
  { id: "shuffle", name: "Shuffle", swing: 0.33, ride: "x.x.x.x.x.x.x.x.", snare: "....X.......X...", kick: "X.....o.X.....o." },
  { id: "swing", name: "Jazz swing", swing: 0.33, ride: "X...x.x.X...x.x.", hat: "....x.......x...", ghost: "......o.......o." },
  { id: "funk", name: "Funk", hat: "xoxoxoxoxoxoxo..", open: "..............x.", snare: "....X.......X...", ghost: ".......o.o.....o", kick: "X.x.......X..x.." },
  { id: "hiphop", name: "Hip hop", swing: 0.12, sixteenth: true, hat: "x.x.x.xxx.x.x.x.", snare: "....X.......X...", kick: "X......x..X....." },
  { id: "country", name: "Country train", ghost: "oooo.oooooo.oooo", snare: "....x......x....", hat: "..x...x...x...x.", kick: "X.......X......." },
  { id: "reggae", name: "Reggae one drop", hat: "x.x.x.x.x.x.x.x.", rim: "........X.......", kick: "........X......." },
  { id: "bossa", name: "Bossa nova", hat: "x.x.x.x.x.x.x.x.", rim: "X..x..x...x..x..", kick: "X.....xxX.....xx" },
  { id: "waltz", name: "Waltz, 3 beats", steps: 12, ride: "x...x...x...", snare: "....o...o...", kick: "X..........." },
  { id: "six", name: "Slow six eight, 3 beats", steps: 12, hat: "x.x.x.x.x.x.", snare: "......X.....", kick: "X.........o." }
];
var beatOf = function (id) { return BEATS.filter(function (b) { return b.id === id; })[0] || BEATS[0]; };
// How the chords are played: [where in the beat pattern, how long, loudness, which notes]. Which: "a" all, "h" the high ones, a number is one note going up.
var STYLES = [["held", "Held, one long chord"], ["pulse", "On every beat"], ["strum", "Strummed"], ["arp", "One note at a time, going up"], ["roll", "One note at a time, up and down"], ["off", "Short, between the beats"], ["boom", "Boom chick: bass, then chord"], ["push", "Pop push"]];
function hits(style, beats) {
  var out = [], b;
  if (style === "held") return [[0, beats, 0.95, "a"]];
  for (b = 0; b < beats; b++) {
    var four = b % 4;
    if (style === "pulse") out.push([b, 0.95, b ? 0.75 : 0.95, "a"]);
    else if (style === "strum") { if (four !== 2) out.push([b, four === 0 ? 1 : 0.5, four % 2 ? 0.95 : 0.85, "s"]); if (four !== 0) out.push([b + 0.5, 0.5, 0.55, "u"]); }
    else if (style === "arp") { out.push([b, 1.4, b ? 0.8 : 0.95, b * 2]); out.push([b + 0.5, 1.4, 0.7, b * 2 + 1]); }
    else if (style === "roll") { out.push([b, 1.4, b ? 0.8 : 0.95, "r" + b * 2]); out.push([b + 0.5, 1.4, 0.7, "r" + (b * 2 + 1)]); }
    else if (style === "off") out.push([b + 0.5, 0.28, 0.85, "a"]);
    else if (style === "boom") { if (b % 2) out.push([b, 0.45, 0.8, "a"]); else if (beats === 1) out.push([b + 0.5, 0.4, 0.75, "a"]); }
    else if (style === "push") { if (four === 0) out.push([b, 1.4, 0.95, "a"]); if (four === 1 && b + 1 <= beats) out.push([b + 0.5, 1.4, 0.8, "a"]); if (four === 3) out.push([b, 0.9, 0.75, "a"]); }
  }
  return out;
}
function lengthBeats(L) { return L.chords.reduce(function (s, c) { return s + c.beats; }, 0); }
function seconds(L) { return lengthBeats(L) * 60 / L.tempo; }
// Everything the loop plays: when (in beats), how long, which note, how loud, and which part.
function events(L) {
  var ev = [], at = 0, before = null, total = lengthBeats(L), drum = beatOf(L.beat), sw = drum.swing || 0;
  var late = function (t) { if (!sw) return t; var u = drum.sixteenth ? 0.5 : 1, k = t / u - Math.floor(t / u); return Math.abs(k - 0.5) < 0.01 ? t + u * sw * 0.5 : t; };
  // The first chord also stays near the last one, so the loop turns round smoothly.
  L.chords.forEach(function (c) {
    var v = CST.voicing(c, before), n = v.length; before = v;
    hits(L.style, c.beats).forEach(function (h) {
      var which = h[3], list = v;
      if (typeof which === "number") list = [v[which % n] + 12 * (Math.floor(which / n) % 2)];
      else if (which[0] === "r") { var span = Math.max(1, 2 * n - 2), k = parseInt(which.slice(1), 10) % span; list = [v[k < n ? k : span - k]]; }
      if (which === "u") list = v.slice(-3).reverse();
      var strum = which === "s" || which === "u" ? 0.018 * L.tempo / 60 : L.inst === "guitar" ? 0.012 * L.tempo / 60 : 0;
      list.forEach(function (m, i) { ev.push({ t: late(at + h[0]) + i * strum, d: Math.min(h[1], c.beats - h[0]), n: m, v: h[2], p: "chord" }); });
    });
    if (L.bass) {
      var bn = CST.bassOf(c), fifth = c.kind && CST.KIND[c.kind].iv.indexOf(7) >= 0 && c.bass === null && !c.notes ? bn + (bn > 40 ? -5 : 7) : bn, t = 0;
      if (L.style === "held") ev.push({ t: at, d: c.beats, n: bn, v: 0.9, p: "bass" });
      else while (t < c.beats) { ev.push({ t: at + t, d: Math.min(1.9, c.beats - t), n: t % 4 === 2 ? fifth : bn, v: t ? 0.75 : 0.9, p: "bass" }); t += 2; }
    }
    at += c.beats;
  });
  if (drum.id === "click") for (var b = 0; b < total; b++) ev.push({ t: b, d: 0.1, n: b % (L.meter || 4) ? "tick" : "tock", v: 0.8, p: "drum" });
  else if (drum.id !== "none") {
    var steps = drum.steps || 16, amp = { x: 0.75, o: 0.42, X: 1 };
    for (var s = 0; s < total * 4; s++) for (var name in DRUM) { var ch = drum[name] && drum[name][s % steps]; if (amp[ch]) ev.push({ t: late(s / 4), d: 0.2, n: name, v: amp[ch], p: "drum" }); }
  }
  return ev.sort(function (a, b) { return a.t - b.t; });
}
// Sounds that were made are kept, so changing one chord is quick. The oldest go when there are many.
var made = new Map(), kept = 0;
function tone(inst, n, secs) {
  var len = Math.ceil(secs * 2) / 2, key = inst + "|" + n, have = made.get(key);
  if (have && have.secs >= len) { made.delete(key); made.set(key, have); return have.b; }
  if (have) { kept -= have.b.length; made.delete(key); }
  seed = 1000 + n * 77; var b = (DRUM[n] || function () { return MAKE[inst](n, Math.ceil(len * RATE)); })(); have = { b: b, secs: DRUM[n] ? 99 : len }; made.set(key, have); kept += b.length;
  while (kept > 24e6 && made.size > 1) { var k = made.keys().next().value; kept -= made.get(k).b.length; made.delete(k); }
  return b;
}
// Lays one note into the mix. wrap: what sticks out at the end goes on at the start, so a loop has no gap.
function lay(l, r, b, at, hold, tail, gain, pan, wrap) {
  var n = l.length, a = Math.min(b.length, hold + tail), gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan), p = at, i = 0, step = 1 / tail;
  if (wrap) p %= n; else a = Math.min(a, n - at);
  for (; i < a; i++) { var x = b[i]; if (i > hold) x *= 1 - (i - hold) * step; l[p] += x * gl; r[p] += x * gr; if (++p >= n) p = 0; }
}
// Stops the mix from ever going over the top, gently.
function soften(l, r) { [l, r].forEach(function (b) { for (var i = 0; i < b.length; i++) { var x = b[i]; if (x > 0.7) b[i] = 0.7 + 0.3 * Math.tanh((x - 0.7) / 0.3) * 0.98; else if (x < -0.7) b[i] = -0.7 - 0.3 * Math.tanh((-x - 0.7) / 0.3) * 0.98; } }); }
var TAIL = { guitar: 0.16, bells: 0.6, pad: 0.35, strings: 0.22, organ: 0.05, flute: 0.08, bass: 0.07 };
function render(L, times, ring) {
  var one = Math.round(seconds(L) * RATE); times = times || 1; var extra = ring ? 2 * RATE : 0, n = one * times + extra, l = new Float32Array(n), r = new Float32Array(n), q = 60 / L.tempo, ev = events(L), mix = L.mix || {};
  for (var k = 0; k < times; k++) ev.forEach(function (e) {
    var inst = e.p === "chord" ? L.inst : e.p, at = one * k + Math.round(e.t * q * RATE), tail = Math.round((TAIL[inst] || 0.12) * RATE);
    if (e.p === "drum") { var b = tone("drum", e.n, 0); lay(l, r, b, at, b.length, 1, e.v * 0.6 * level(mix.drums), PAN[e.n], !ring); return; }
    var hold = Math.round(e.d * q * RATE), pan = e.p === "bass" ? 0 : Math.max(-0.35, Math.min(0.35, (e.n - 62) / 60));
    lay(l, r, tone(inst, e.n, (hold + tail) / RATE), at, hold, tail, e.v * LEVEL[inst] * level(e.p === "bass" ? mix.bass : mix.chords), pan, !ring);
  });
  for (var z = 0; z < n; z++) { l[z] *= 0.8; r[z] *= 0.8; }
  soften(l, r); return { l: l, r: r };
}
function level(x) { return (x === undefined ? 80 : x) / 80; }
// A few notes, one after another or together: [[when, [notes], how long, loudness], ...] in seconds.
function notes(list, inst) {
  var end = 0; list.forEach(function (x) { end = Math.max(end, x[0] + x[2]); });
  var n = Math.ceil((end + 0.4) * RATE), l = new Float32Array(n), r = new Float32Array(n), tail = Math.round(0.3 * RATE);
  list.forEach(function (x) { x[1].forEach(function (m, i) { lay(l, r, tone(inst, m, x[2] + 0.3), Math.round((x[0] + (inst === "guitar" ? i * 0.018 : 0)) * RATE), Math.round(x[2] * RATE), tail, (x[3] || 0.9) * LEVEL[inst], Math.max(-0.35, Math.min(0.35, (m - 62) / 60)), false); }); });
  soften(l, r); return { l: l, r: r };
}
// The app's own short sounds.
var UI = {
  right: [[0, 72, 0.12], [0.1, 76, 0.12], [0.2, 79, 0.35]], wrong: [[0, 58, 0.18], [0.16, 53, 0.35]], paste: [[0, 67, 0.08], [0.07, 74, 0.2]], copy: [[0, 74, 0.12]], gone: [[0, 62, 0.08], [0.07, 55, 0.18]],
  edge: [[0, 43, 0.12]], done: [[0, 67, 0.12], [0.11, 72, 0.12], [0.22, 76, 0.12], [0.33, 84, 0.5]], on: [[0, 72, 0.12]], off: [[0, 65, 0.12]]
};
function ui(name) { return notes((UI[name] || UI.on).map(function (x) { return [x[0], [x[1]], x[2], 0.6]; }), "bells"); }
function header(n, bits, fmt) {
  var h = new DataView(new ArrayBuffer(44)), w = function (o, s) { for (var i = 0; i < 4; i++) h.setUint8(o + i, s.charCodeAt(i)); }, by = bits / 4;
  w(0, "RIFF"); h.setUint32(4, 36 + n * by, true); w(8, "WAVE"); w(12, "fmt "); h.setUint32(16, 16, true); h.setUint16(20, fmt, true); h.setUint16(22, 2, true); h.setUint32(24, RATE, true); h.setUint32(28, RATE * by, true); h.setUint16(32, by, true); h.setUint16(34, bits, true); w(36, "data"); h.setUint32(40, n * by, true);
  return new Uint8Array(h.buffer);
}
// For playing: 32-bit numbers just as they are. For keeping: 24-bit, which every music program opens.
function wavFloat(b) { var n = b.l.length, f = new Float32Array(n * 2); for (var i = 0; i < n; i++) { f[2 * i] = b.l[i]; f[2 * i + 1] = b.r[i]; } var out = new Uint8Array(44 + n * 8); out.set(header(n, 32, 3)); out.set(new Uint8Array(f.buffer), 44); return out; }
function wav24(b) { var n = b.l.length, out = new Uint8Array(44 + n * 6), o = 44; out.set(header(n, 24, 1)); for (var i = 0; i < n; i++) for (var c = 0; c < 2; c++) { var s = Math.round(Math.max(-1, Math.min(1, c ? b.r[i] : b.l[i])) * 8388607); out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; } return out; }
var PROGRAM = { piano: 0, epiano: 4, guitar: 25, organ: 16, strings: 48, pad: 89, bells: 14, flute: 73, bass: 33 };
// o: name, tempo, meter. tracks: [name, channel, program, notes [{ t, d, n, v, word }]], times in beats.
function midi(o, tracks) {
  var TPQ = 480, vlq = function (n) { var o = [n & 127]; while (n >>= 7) o.unshift((n & 127) | 128); return o; }, str = function (s) { return String(s).replace(/[’‘]/g, "'").split("").map(function (c) { var k = c.charCodeAt(0); return k < 127 ? k : 63; }); };
  var track = function (b) { b.push(0, 0xff, 0x2f, 0); return str("MTrk").concat([b.length >>> 24, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255], b); };
  var us = Math.round(6e7 / o.tempo), name = str(o.name).slice(0, 100), all = [track([0, 0xff, 3, name.length].concat(name, [0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, o.meter || 4, 2, 24, 8]))];
  tracks.forEach(function (p) {
    var ev = []; p[3].forEach(function (e) { var n = p[1] === 9 ? GM[e.n] : e.n, t = Math.max(0, Math.round(e.t * TPQ)); if (e.word) { var w = str(e.word).slice(0, 100); ev.push([t, 0.5, [0xff, 5, w.length].concat(w)]); } ev.push([t, 1, [0x90 | p[1], n, Math.max(1, Math.min(127, Math.round(30 + e.v * 85)))]]); ev.push([t + Math.max(30, Math.round(e.d * TPQ) - 10), 0, [0x80 | p[1], n, 0]]); });
    if (!ev.length) return; ev.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var nm = str(p[0]), b = [0, 0xff, 3, nm.length].concat(nm, [0, 0xc0 | p[1], p[2]]), last = 0; ev.forEach(function (e) { Array.prototype.push.apply(b, vlq(e[0] - last)); Array.prototype.push.apply(b, e[2]); last = e[0]; }); all.push(track(b));
  });
  var out = str("MThd").concat([0, 0, 0, 6, 0, 1, 0, all.length, TPQ >> 8, TPQ & 255]); all.forEach(function (t) { out = out.concat(t); }); return Uint8Array.from(out);
}
return { RATE: RATE, INSTRUMENTS: INSTRUMENTS, BEATS: BEATS, STYLES: STYLES, UI: Object.keys(UI), beatOf: beatOf, events: events, lengthBeats: lengthBeats, seconds: seconds, render: render, notes: notes, ui: ui, wavFloat: wavFloat, wav24: wav24, midi: midi, tone: tone, lay: lay, soften: soften, LEVEL: LEVEL, PAN: PAN, TAIL: TAIL, GM: GM, PROGRAM: PROGRAM };
})();
if (typeof module !== "undefined") module.exports = CSY;
