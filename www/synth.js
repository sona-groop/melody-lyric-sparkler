// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler: the band. Instruments, bass and drums, WAV files and MIDI files. No recordings are used.
// Shared with Chord Snap. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var CSY = (function () {
"use strict";
var RATE = 48000, TAU = Math.PI * 2, seed = 1;
function noise() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; }
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
var INSTRUMENTS = [["piano", "Piano"], ["epiano", "Electric piano"], ["guitar", "Guitar"], ["organ", "Organ"], ["strings", "Strings"], ["pad", "Soft pad"], ["bells", "Bells"]];
// More players, for all the genres of Melody Lyric Sparkler.
var MORE = [["nylon", "Spanish guitar"], ["dist", "Electric guitar with distortion"], ["clean", "Electric guitar"], ["banjo", "Banjo"], ["mandolin", "Mandolin"], ["harp", "Harp"], ["sitar", "Sitar"], ["koto", "Koto"], ["harpsichord", "Harpsichord"], ["fiddle", "Fiddle"], ["accordion", "Accordion"], ["brass", "Brass"], ["sax", "Saxophone"], ["choir", "Choir"], ["synth", "Synthesizer"], ["pluck", "Short synthesizer"], ["chip", "Game computer"], ["marimba", "Marimba"], ["steelpan", "Steel drums"], ["pipes", "Bagpipes"], ["upright", "Double bass"], ["synthbass", "Synthesizer bass"], ["sub", "Deep bass"]];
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
  bass: function (n, len) { var b = new Float32Array(len), f = hz(n); [1, 0.6, 0.3, 0.14, 0.07].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.75, 1.5 / (i + 1), 0.006, 0); }); for (var i = 0; i < Math.min(len, 900); i++) b[i] += noise() * 0.1 * Math.exp(-i / 160); return b; },
  nylon: function (n, len) { return lowpass(string(n, len, 0.28, 0.32, 3), 3200); },
  clean: function (n, len) { var b = string(n, len, 0.7, 0.12, 4.5); for (var i = 0; i < len; i++) b[i] = Math.tanh(b[i] * 1.6) * (1 + 0.15 * Math.sin(TAU * 5 * i / RATE)); return lowpass(b, 4500); },
  // A string that never stops ringing, pushed through a small, loud amplifier.
  dist: function (n, len) { var b = string(n, len, 0.8, 0.13, 9), f = saws(n, len, [0.9985, 1.0015], 3000, 0.004), k = Math.exp(-1 / (2.4 * RATE)), e = 1; for (var i = 0; i < len; i++) { b[i] = Math.tanh((b[i] * 1.1 + f[i] * 2.2 * e) * 4); e *= k; } return highpass(lowpass(lowpass(b, 3600), 5200), 90); },
  banjo: function (n, len) { return highpass(string(n, len, 0.95, 0.06, 1.1), 260); },
  mandolin: function (n, len) { var a = string(n, len, 0.85, 0.1, 1.6), b = string(n + 0.07, len, 0.85, 0.12, 1.5); for (var i = 0; i < len; i++) a[i] = (a[i] + b[i]) * 0.7; return highpass(a, 180); },
  harp: function (n, len) { var b = new Float32Array(len), f = hz(n); [1, 0.45, 0.2, 0.08, 0.05].forEach(function (g, i) { sine(b, f * (i + 1), g, 1.7 * Math.pow(2, (60 - n) / 30) / (i + 1), 0.002, i); }); return b; },
  sitar: function (n, len) { var b = string(n, len, 0.95, 0.05, 6); for (var i = 0; i < len; i++) { var x = b[i] * 3; b[i] = Math.tanh(x + 0.6 * x * x) * 0.6; } return highpass(b, 220); },
  koto: function (n, len) { return highpass(string(n, len, 0.75, 0.22, 2.4), 120); },
  harpsichord: function (n, len) { var a = string(n, len, 0.98, 0.09, 3.2), b = string(n + 12, len, 0.98, 0.11, 2.2); for (var i = 0; i < len; i++) a[i] = a[i] * 0.8 + b[i] * 0.4; return highpass(a, 200); },
  fiddle: function (n, len) { return bowed(n, len, 0.06, 3800, 5.6, 0.0075); },
  accordion: function (n, len) { var a = reed(n, len, [0.9965, 1, 1.0035], [1, 0.75, 0.6, 0.45, 0.35, 0.28, 0.2, 0.14, 0.1], 0.014); return a; },
  brass: function (n, len) { var a = saws(n, len, [0.998, 1, 1.0025], 1500, 0.035), c = saws(n, len, [0.999, 1.001], 5200, 0.05); for (var i = 0; i < len; i++) { var t = i / RATE; a[i] += c[i] * (0.55 * Math.exp(-t * 5) + 0.22); } return a; },
  sax: function (n, len) { var b = bowed(n, len, 0.045, 2600, 5, 0.006), v = 0; for (var i = 0; i < len; i++) { v += (noise() - v) * 0.3; b[i] = Math.tanh(b[i] * 1.8) * 0.7 + v * 0.05 * Math.min(1, i / 2400); } return b; },
  // Many people on "ah": a buzzing sound through the two strongest ways a mouth rings.
  choir: function (n, len) { var a = saws(n, len, [0.992, 0.997, 1.002, 1.008], 7000, 0.16), b = new Float32Array(len); [[730, 90, 1], [1090, 110, 0.6], [2440, 160, 0.22]].forEach(function (r) { var q = Math.exp(-Math.PI * r[1] / RATE), c1 = 2 * q * Math.cos(TAU * r[0] / RATE), c2 = -q * q, g = (1 - q) * r[2] * 3, y1 = 0, y2 = 0; for (var i = 0; i < len; i++) { var y = a[i] * g + c1 * y1 + c2 * y2; y2 = y1; y1 = y; b[i] += y; } }); for (var i = 0; i < len; i++) b[i] = Math.tanh(b[i] * 0.25) * 2 + a[i] * 0.12; return b; },
  synth: function (n, len) { return saws(n, len, [0.989, 0.996, 1, 1.005, 1.012], 5200, 0.012); },
  pluck: function (n, len) { var a = saws(n, len, [0.997, 1.003], 4800, 0.002), v = 0; for (var i = 0; i < len; i++) { var t = i / RATE, k = 1 - Math.exp(-TAU * (300 + 5200 * Math.exp(-t * 13)) / RATE); v += (a[i] - v) * k; a[i] = v * Math.exp(-t * 4.5); } return a; },
  chip: function (n, len) { return reed(n, len, [1], [1, 0, 0.333, 0, 0.2, 0, 0.143, 0, 0.111, 0, 0.09, 0, 0.077], 0.002); },
  marimba: function (n, len) { var b = new Float32Array(len), f = hz(n); sine(b, f, 1, 0.42 * Math.pow(2, (60 - n) / 24), 0.001); sine(b, f * 3.93, 0.28, 0.09, 0.0006); sine(b, f * 9.2, 0.1, 0.03, 0.0004); return b; },
  steelpan: function (n, len) { var b = new Float32Array(len), f = hz(n); [[1, 0.8, 0.55], [2.003, 0.55, 0.42], [3.01, 0.22, 0.2], [4.02, 0.16, 0.16], [5.4, 0.07, 0.06]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.004, i); }); return b; },
  pipes: function (n, len) { return highpass(reed(n, len, [0.999, 1.0015], [0.6, 0.8, 1, 0.9, 0.7, 0.55, 0.4, 0.3, 0.25, 0.18, 0.12], 0.02), 300); },
  upright: function (n, len) { var b = new Float32Array(len), f = hz(n); [1, 0.5, 0.34, 0.12, 0.06].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.85, 0.62 / (0.6 + i * 0.6), 0.009, i); }); for (var i = 0; i < Math.min(len, 1300); i++) b[i] += noise() * 0.13 * Math.exp(-i / 260); return lowpass(b, 2600); },
  synthbass: function (n, len) { var a = saws(n, len, [0.998, 1.002], 6000, 0.003), v = 0, w = 0; for (var i = 0; i < len; i++) { var k = 1 - Math.exp(-TAU * (180 + 1500 * Math.exp(-i / RATE * 9)) / RATE); v += (a[i] - v) * k; w += (v - w) * k; a[i] = w * 1.6; } return a; },
  sub: function (n, len) { var b = new Float32Array(len), p = 0, f = hz(n); for (var i = 0; i < len; i++) { var t = i / RATE; p += TAU * f * (1 + 1.4 * Math.exp(-t * 45)) / RATE; b[i] = Math.tanh(Math.sin(p) * 1.9) * Math.exp(-t * 1.1) * Math.min(1, i / 60) * 0.95; } return b; }
};
// A plucked string of any kind. bright: how sharp the pick is, where: how near the end it is picked, ring: how long it sounds.
function string(n, len, bright, where, ring) {
  var b = new Float32Array(len), f = hz(n), per = RATE / f - 0.5, N = Math.floor(per), fr = per - N, r = new Float32Array(N + 1), i, v = 0, src;
  for (i = 0; i <= N; i++) { v += (noise() - v) * bright; r[i] = v; } src = r.slice(); var pick = Math.max(1, Math.floor(N * where)); for (i = 0; i <= N; i++) r[i] = src[i] - 0.7 * src[(i + N + 1 - pick) % (N + 1)];
  var p = 0, keep = Math.pow(0.001, 1 / (f * ring * Math.pow(2, (60 - n) / 36))), last = 0; for (i = 0; i < len; i++) { var a = r[p], c = r[p + 1 > N ? 0 : p + 1], y = a + (c - a) * (1 - fr); r[p] = (y + last) * 0.5 * keep; last = y; p = p + 1 > N ? 0 : p + 1; b[i] = y * 1.3; }
  return highpass(b, 60);
}
// One long note of a bow or a reed that swings a little, more as it gets longer.
function bowed(n, len, attack, cut, speed, wide) {
  var b = new Float32Array(len), f = hz(n), p = 0; for (var i = 0; i < len; i++) { var t = i / RATE, st = f * (1 + wide * Math.min(1, t * 2.5) * Math.sin(TAU * speed * t)) / RATE; p += st; if (p >= 1) p -= 1; var v = 2 * p - 1, x; if (p < st) { x = p / st; v -= x + x - x * x - 1; } else if (p > 1 - st) { x = (p - 1) / st; v -= x * x + x + x + 1; } b[i] = v * 0.6 * Math.min(1, t / attack); }
  lowpass(b, cut); return highpass(lowpass(b, cut * 1.7), 160);
}
function reed(n, len, tune, over, attack) { var b = new Float32Array(len), f = hz(n); tune.forEach(function (d, k) { over.forEach(function (g, i) { if (g) sine(b, f * d * (i + 1), g * 0.3 / tune.length, 0, attack, k * 2 + i * (k + 1)); }); }); return b; }
function saws(n, len, tune, cut, attack) {
  var b = new Float32Array(len), f = hz(n);
  tune.forEach(function (d, k) { var p = (k * 0.37) % 1, st = f * d / RATE; for (var i = 0; i < len; i++) { p += st; if (p >= 1) p -= 1; var v = 2 * p - 1; if (p < st) v -= (function (x) { return x + x - x * x - 1; })(p / st); else if (p > 1 - st) v -= (function (x) { return x * x + x + x + 1; })((p - 1) / st); b[i] += v * 0.3; } });
  lowpass(b, cut); lowpass(b, cut * 1.6); var a = attack * RATE; for (var i = 0; i < Math.min(len, a); i++) b[i] *= i / a; return b;
}
// How loud each instrument is, so that they match.
var LEVEL = { piano: 0.2, epiano: 0.2, guitar: 0.27, organ: 0.12, strings: 0.2, pad: 0.36, bells: 0.17, flute: 0.2, bass: 0.36, nylon: 0.4, clean: 0.26, dist: 0.08, banjo: 0.36, mandolin: 0.32, harp: 0.13, sitar: 0.34, koto: 0.36, harpsichord: 0.34, fiddle: 0.19, accordion: 0.28, brass: 0.26, sax: 0.19, choir: 0.12, synth: 0.13, pluck: 0.7, chip: 0.25, marimba: 0.2, steelpan: 0.16, pipes: 0.16, upright: 0.36, synthbass: 0.62, sub: 0.3 };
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
  // More things to hit, for all the genres.
  boom: function () { var b = new Float32Array(RATE * 0.6), p = 0; for (var i = 0; i < b.length; i++) { var t = i / RATE; p += TAU * (45 + 130 * Math.exp(-t * 30)) / RATE; b[i] = Math.tanh(Math.sin(p) * 1.6) * Math.exp(-t * 6) * 0.95; } return b; },
  conga: function () { return skin(205, 0.17, 0.5); }, tumba: function () { return skin(150, 0.24, 0.6); }, slap: function () { var b = skin(330, 0.05, 0.4), i; for (i = 0; i < b.length; i++) b[i] += noise() * 0.35 * Math.exp(-i / 260); return b; }, timbale: function () { var b = skin(400, 0.1, 0.4); sine(b, 1130, 0.12, 0.08); return b; }, taiko: function () { return skin(72, 0.4, 0.95); },
  clave: function () { var b = new Float32Array(RATE * 0.09); sine(b, 2480, 0.55, 0.018, 0.0003); return b; },
  cowbell: function () { var b = new Float32Array(RATE * 0.25); sine(b, 562, 0.3, 0.07, 0.0005); sine(b, 845, 0.3, 0.06, 0.0005); sine(b, 1686, 0.12, 0.03, 0.0005); return b; },
  tamb: function () { var b = new Float32Array(RATE * 0.16); for (var i = 0; i < b.length; i++) b[i] = noise() * Math.exp(-i / RATE * 32) * 0.3; highpass(b, 6500); [5900, 7400, 9100].forEach(function (f, i) { sine(b, f, 0.07, 0.05, 0.001, i); }); return b; },
  tick: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1050, 0.5, 0.012, 0.0004); return b; },
  tock: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1580, 0.6, 0.014, 0.0004); return b; }
};
function skin(f, long, loud) { var b = new Float32Array(Math.round(RATE * long * 3)), p = 0; for (var i = 0; i < b.length; i++) { var t = i / RATE; p += TAU * f * (1 + 0.35 * Math.exp(-t * 40)) / RATE; b[i] = (Math.sin(p) * Math.exp(-t / long * 1.8) + 0.3 * Math.sin(p * 1.59) * Math.exp(-t / long * 4) + noise() * 0.2 * Math.exp(-t * 300)) * loud; } return b; }
var PAN = { boom: 0, conga: -0.25, tumba: -0.3, slap: -0.2, timbale: 0.3, taiko: 0, clave: 0.35, cowbell: 0.25, tamb: 0.2, kick: 0, snare: 0.05, ghost: 0.05, rim: 0.2, hat: 0.3, open: 0.3, ride: -0.35, shaker: -0.3, clap: 0, crash: 0.25, tom: -0.2, tick: 0, tock: 0 }, GM = { boom: 35, conga: 63, tumba: 64, slap: 62, timbale: 65, taiko: 41, clave: 75, cowbell: 56, tamb: 54, kick: 36, snare: 38, ghost: 38, rim: 37, hat: 42, open: 46, ride: 51, shaker: 70, clap: 39, crash: 49, tom: 45, tick: 77, tock: 76 };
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
// Beats for more genres. per: hits in one beat when it is not 4.
var WORLD = [
  { id: "hardrock", name: "Hard rock", hat: "x.x.x.x.x.x.x.x.", open: "......x.......x.", snare: "....X.......X...", kick: "X.x.....X.x...x." },
  { id: "metal", name: "Heavy metal with double bass drum", ride: "x...x...x...x...", snare: "....X.......X...", kick: "xxxxxxxxxxxxxxxx" },
  { id: "punk", name: "Fast punk", hat: "xxxxxxxxxxxxxxxx", snare: "..X...X...X...X.", kick: "X...X..xX...X..." },
  { id: "blues", name: "Slow blues in threes", per: 3, steps: 12, ride: "x.xx.xx.xx.x", snare: "...X.....X..", kick: "X....oX....." },
  { id: "doowop", name: "Doo-wop in threes", per: 3, steps: 12, hat: "xoxxoxxoxxox", snare: "...X.....X..", kick: "X.....X.x..." },
  { id: "motown", name: "Motown", snare: "X...X...X...X...", tamb: "..x.X.x...x.X.x.", kick: "X.....x.X.x....." },
  { id: "disco", name: "Disco", hat: "x.o.x.o.x.o.x.o.", open: "..x...x...x...x.", snare: "....X.......X...", kick: "X...X...X...X..." },
  { id: "house", name: "House", open: "..x...x...x...x.", shaker: "oooooooooooooooo", clap: "....X.......X...", kick: "X...X...X...X..." },
  { id: "techno", name: "Techno", hat: "..x...x...x...x.", rim: "...x..x....x..x.", ride: "o...o...o...o...", boom: "X...X...X...X..." },
  { id: "trance", name: "Trance", open: "..X...X...X...X.", hat: "oooooooooooooooo", clap: "....X.......X...", kick: "X...X...X...X..." },
  { id: "dnb", name: "Drum and bass", hat: "x.x.x.x.x.x.x.x.", snare: "..X...X...X...X.", ghost: ".....o.o.....o.o", kick: "X....x..X....x.." },
  { id: "dubstep", name: "Dubstep, half time", hat: "x..x..x.x..x..x.", snare: "........X.......", boom: "X.....x.......x." },
  { id: "trap", name: "Trap", hat: "x.x.x.xxx.x.xxxx", clap: "........X.......", boom: "X......x..x....." },
  { id: "boombap", name: "Boom bap", swing: 0.14, sixteenth: true, hat: "x.x.x.x.x.x.x.x.", snare: "....X.......X...", ghost: ".......o.o......", kick: "X.x.......X..o.." },
  { id: "lofi", name: "Lazy lo-fi", swing: 0.2, sixteenth: true, hat: "o.o.o.o.o.o.o.o.", rim: "....x.......x...", kick: "x......o..x....." },
  { id: "reggaeton", name: "Reggaeton", hat: "o.o.o.o.o.o.o.o.", snare: "...X..X....X..X.", kick: "X...X...X...X..." },
  { id: "dancehall", name: "Dancehall", hat: "..x...x...x...x.", rim: "...x..x....x..x.", snare: "......X.......X.", boom: "X..x....X..x...." },
  { id: "salsa", name: "Salsa", clave: "x..x..x...x.x...", cowbell: "x...x.x.x...x.x.", conga: "......xx......xx", slap: "..x.......x.....", tumba: ".......o.....o.." },
  { id: "cumbia", name: "Cumbia", shaker: "x.xxx.xxx.xxx.xx", conga: "..x...x...x...x.", tumba: "X.......X.......", kick: "x...x...x...x..." },
  { id: "bachata", name: "Bachata", shaker: "xoxoxoxoxoxoxoxo", conga: "x...x...x.......", tumba: "............X.x." },
  { id: "samba", name: "Samba", shaker: "XoxXXoxXXoxXXoxX", tamb: "x..x..x..x..x.x.", rim: "x.x..x.x.x..x.x.", taiko: "....X.......X...", kick: "x..xx..xx..xx..x" },
  { id: "tango", name: "Tango", rim: "x...x...x...x.x.", taiko: "o............o.." },
  { id: "bolero", name: "Bolero", shaker: "x.xxx.x.x.x.x.x.", conga: "......x.......xx", tumba: "x..........x....", rim: "x...x...x...x..." },
  { id: "flamenco", name: "Flamenco claps", clap: "x..x..x.x..x..x.", taiko: "X.......X.......", slap: "....x..x....x.xx" },
  { id: "afrobeat", name: "Afrobeat", shaker: "x.oxx.oxx.oxx.ox", rim: "x..x..x...x.x...", conga: "..x..xx...x..xx.", kick: "X.....x...x.....", snare: "......o.....x..." },
  { id: "amapiano", name: "Amapiano", shaker: "xoxxxoxxxoxxxoxx", rim: "...x..x....x....", clap: "....x.......x...", boom: "x..x..x...x..x.." },
  { id: "calypso", name: "Calypso", hat: "x.xxx.xxx.xxx.xx", cowbell: "x..x..x.x..x..x.", snare: "......x.......x.", kick: "X...X...X...X..." },
  { id: "ska", name: "Ska", hat: "..x...x...x...x.", rim: "....x.......x...", snare: "....X.......X...", kick: "X...X...X...X..." },
  { id: "polka", name: "Polka", hat: "..x...x...x...x.", snare: "..x...x...x...x.", kick: "X...X...X...X..." },
  { id: "march", name: "March", snare: "x.xxx.x.x.xxxxxx", kick: "X...X...X...X..." },
  { id: "reel", name: "Irish reel", taiko: "X..xo.x.X..xo.x.", tamb: "..o...o...o...o." },
  { id: "heart", name: "Slow drum, like a heart", taiko: "X...o...X...o..." },
  { id: "stomp", name: "Stomp and clap", taiko: "X.......X.......", clap: "....X.......X..." },
  { id: "rockabilly", name: "Rock and roll", swing: 0.22, ride: "x.x.x.x.x.x.x.x.", snare: "....X.....x.X...", kick: "X.......X......." },
  { id: "bluegrass", name: "Bluegrass chop", rim: "..x...x...x...x.", taiko: "o...o...o...o..." },
  { id: "bhangra", name: "Bhangra", tumba: "X..X..X.X..X..X.", slap: "..x..x.x..x..x.x", taiko: "X.......X...X...", clap: "....x.......x..." },
  { id: "darbuka", name: "Middle Eastern", tumba: "X.....X.X.......", slap: "..x.x....x..x.x.", tamb: "x.x.x.x.x.x.x.x." },
  { id: "tabla", name: "Indian drums", conga: "x.xxx.xxx.xx..xx", tumba: "X.....x.X.......", tamb: "....o.......o..." },
  { id: "drums", name: "Big drums", taiko: "X..x..x.X.x.X.xx", tom: "....x.......x..x" },
  { id: "chip", name: "Game computer drums", hat: "x.x.x.x.x.x.x.x.", snare: "....X.......X..x", kick: "X..x..x.X..x...." },
  { id: "brushes", name: "Soft brushes", ghost: "o.x.o.x.o.x.o.x.", ride: "o.......o......." },
  { id: "marchwaltz", name: "Oompah waltz, 3 beats", steps: 12, snare: "....x...x...", tamb: "....o...o...", kick: "X..........." }
];
BEATS = BEATS.concat(WORLD);
var beatOf = function (id) { return BEATS.filter(function (b) { return b.id === id; })[0] || BEATS[0]; };
// How the chords are played: [where in the beat pattern, how long, loudness, which notes]. Which: "a" all, "h" the high ones, a number is one note going up.
var STYLES = [["held", "Held, one long chord"], ["pulse", "On every beat"], ["strum", "Strummed"], ["arp", "One note at a time, going up"], ["roll", "One note at a time, up and down"], ["off", "Short, between the beats"], ["boom", "Boom chick: bass, then chord"], ["push", "Pop push"]];
// The same for more genres, as one bar of sixteenth notes: x all notes, X strong, o soft, s and u strummed down and up, h the high notes,
// and a number for one note of the chord. The second value: how long a note may last.
var COMP = {
  power: ["X.....x.X.....x.", 1.5], chug: ["X.o.o.o.X.o.o.o.", 0.4], gallop: ["X.xxX.xxX.xxX.xx", 0.22], stabs: ["X..x..x...x..x..", 0.45], scratch: ["..xo..x...xo..xo", 0.16], disco16: ["x.oxx.oxx.oxx.ox", 0.18],
  montuno: ["X..x.xx.X..x.xx.", 0.4], tresillo: ["X..x..x.X..x..x.", 0.7], bossa: ["x..x...xx..x..x.", 0.8], picking: ["0213021302130213", 0.6], arp16: ["0123432101234321", 0.35], arp8: ["0.1.2.3.4.3.2.1.", 0.5],
  tango: ["X...x...X...x.x.", 0.3], tremolo: ["Xxxxxxxxxxxxxxxx", 0.27], horns: ["X.x...X.X......x", 0.35], flick: ["s..us.u.s..us.uu", 0.4], drive: ["x.x.x.x.x.x.x.x.", 0.42], eastern: ["0.12.1..0.12.3.1", 0.5], lazy: ["x......ox......o", 1.6], chop: ["..x...x...x...x.", 0.3]
};
// The bass: r root, f the 5, o an octave up, t the third, w walking to the next chord.
var LOW = {
  eight: "r.r.r.r.r.r.r.r.", gallop: "r.rrr.rrr.rrr.rr", octaves: "r.o.r.o.r.o.r.o.", between: "..r...r...r...r.", funk: "r..r..o.r..f..o.", tumbao: "r..f..o.r..f..o.", slow: "r......r..r.....", long: "r.......r.......", drone: "r...............", breaks: "r..r..o.r....f..", walk: "w...w...w...w...",
  bossa: "r..f...fr..f...f", two: "r...f...r...f...", four: "r...r...r...r...", dub: "r..r.f..r..r..f.", dembow: "r..r..r.r..r..r.", boogie: "r.t.f.t.r.t.f.t.", rolling: "..rr..rr..rr..rr", trip: "rrrrrrrrrrrr", three: "r.......f..."
};
function hits(style, beats) {
  var out = [], b;
  if (style === "held") return [[0, beats, 0.95, "a"]];
  for (b = 0; b < beats; b++) {
    var four = b % 4;
    if (style === "pulse") out.push([b, 0.95, b ? 0.75 : 0.95, "a"]);
    else if (style === "strum") { if (four !== 2) out.push([b, four === 0 ? 1 : 0.5, four % 2 ? 0.95 : 0.85, "s"]); if (four !== 0) out.push([b + 0.5, 0.5, 0.55, "u"]); }
    else if (style === "arp") { out.push([b, 1.4, b ? 0.8 : 0.95, b * 2]); out.push([b + 0.5, 1.4, 0.7, b * 2 + 1]); }
    else if (style === "roll") { out.push([b, 1.4, b ? 0.8 : 0.95, "r" + b * 2]); out.push([b + 0.5, 1.4, 0.7, "r" + (b * 2 + 1)]); }
    else if (style === "trip") [0, 1, 2].forEach(function (k) { out.push([b + k / 3, 0.36, k ? 0.6 : 0.9, "a"]); });
    else if (style === "off") out.push([b + 0.5, 0.28, 0.85, "a"]);
    else if (style === "boom") { if (b % 2) out.push([b, 0.45, 0.8, "a"]); else if (beats === 1) out.push([b + 0.5, 0.4, 0.75, "a"]); }
    else if (style === "push") { if (four === 0) out.push([b, 1.4, 0.95, "a"]); if (four === 1 && b + 1 <= beats) out.push([b + 0.5, 1.4, 0.8, "a"]); if (four === 3) out.push([b, 0.9, 0.75, "a"]); }
  }
  return out;
}
function patterned(line, at, beats) {
  var w = line[0], from = Math.round(at * 4), n = Math.round(beats * 4), out = [], s, d, x;
  for (s = 0; s < n; s++) { x = w[(from + s) % 16]; if (x === "." && s) continue; if (x === ".") { if (w[0] === ".") continue; x = "x"; } d = 1; while (s + d < n && w[(from + s + d) % 16] === ".") d++;
    out.push([s / 4, Math.min(line[1], d / 4), x === "X" ? 0.95 : x === "o" || x === "u" ? 0.5 : 0.75, x === "s" || x === "u" || x === "h" ? x : x >= "0" && x <= "9" ? +x : "a"]); }
  return out;
}
function lengthBeats(L) { return L.chords.reduce(function (s, c) { return s + c.beats; }, 0); }
function seconds(L) { return lengthBeats(L) * 60 / L.tempo; }
// Everything the loop plays: when (in beats), how long, which note, how loud, and which part.
function events(L) {
  var ev = [], at = 0, before = null, total = lengthBeats(L), drum = beatOf(L.beat), sw = drum.swing || 0;
  var late = function (t) { if (!sw) return t; var u = drum.sixteenth ? 0.5 : 1, k = t / u - Math.floor(t / u); return Math.abs(k - 0.5) < 0.01 ? t + u * sw * 0.5 : t; };
  // The first chord also stays near the last one, so the loop turns round smoothly.
  L.chords.forEach(function (c, ci) {
    var v = CST.voicing(c, before), n = v.length; before = v;
    var line = COMP[L.style], comp = line ? patterned(line, at, c.beats) : hits(L.style, c.beats);
    comp.forEach(function (h) {
      var which = h[3], list = v;
      if (typeof which === "number") list = [v[which % n] + 12 * (Math.floor(which / n) % 2)];
      else if (which[0] === "r") { var span = Math.max(1, 2 * n - 2), k = parseInt(which.slice(1), 10) % span; list = [v[k < n ? k : span - k]]; }
      if (which === "u") list = v.slice(-3).reverse();
      var strum = which === "s" || which === "u" ? 0.018 * L.tempo / 60 : L.inst === "guitar" ? 0.012 * L.tempo / 60 : 0;
      if (which === "h") list = v.slice(-2);
      list.forEach(function (m, i) { ev.push({ t: late(at + h[0]) + i * strum, d: Math.min(h[1], c.beats - h[0]), n: m, v: h[2], p: "chord" }); });
    });
    if (L.bass) {
      var bn = CST.bassOf(c), fifth = c.kind && CST.KIND[c.kind].iv.indexOf(7) >= 0 && c.bass === null && !c.notes ? bn + (bn > 40 ? -5 : 7) : bn, t = 0;
      if (LOW[L.low]) lowLine(c, L.chords[ci + 1] || L.chords[0], bn, fifth);
      else if (L.style === "held") ev.push({ t: at, d: c.beats, n: bn, v: 0.9, p: "bass" });
      else while (t < c.beats) { ev.push({ t: at + t, d: Math.min(1.9, c.beats - t), n: t % 4 === 2 ? fifth : bn, v: t ? 0.75 : 0.9, p: "bass" }); t += 2; }
    }
    at += c.beats;
  });
  // The bass line, one sixteenth note after another. It looks at the bar, not at the chord, so it goes on when the chord changes.
  function lowLine(c, next, bn, fifth) {
    var w = LOW[L.low], per = w.length === 12 && L.low === "trip" ? 3 : 4, bar = w.length, n = Math.round(c.beats * per), from = Math.round(at * per), iv = c.kind ? CST.KIND[c.kind].iv : [0, 7], third = bn + (iv.length > 2 && iv[1] < 7 ? iv[1] : 0), to = CST.bassOf(next), step = 0;
    for (var s = 0; s < n; s++) {
      var x = w[(from + s) % bar]; if (x === "." || !x) { if (s) continue; if (L.low !== "between" && L.low !== "rolling") x = "r"; else continue; }
      var d = 1; while (s + d < n && w[(from + s + d) % bar] === ".") d++; var beats = Math.round(c.beats), k = Math.floor(s / per), note = x === "f" ? fifth : x === "o" ? bn + 12 : x === "t" ? third : bn;
      if (x === "w") note = k === 0 ? bn : k === beats - 1 ? to + (to >= bn ? -1 : 1) : k === 1 ? third : fifth;
      ev.push({ t: late(at + s / per), d: Math.min(L.low === "drone" || L.low === "long" || L.low === "slow" ? 8 : 1.9, d / per * (L.low === "octaves" || L.low === "eight" ? 0.8 : 0.96)), n: note, v: s ? 0.76 : 0.9, p: "bass" });
    }
  }
  if (drum.id === "click") for (var b = 0; b < total; b++) ev.push({ t: b, d: 0.1, n: b % (L.meter || 4) ? "tick" : "tock", v: 0.8, p: "drum" });
  else if (drum.id !== "none") {
    var steps = drum.steps || 16, amp = { x: 0.75, o: 0.42, X: 1 };
    var per = drum.per || 4; for (var s = 0; s < total * per; s++) for (var name in DRUM) { var ch = drum[name] && drum[name][s % steps]; if (amp[ch]) ev.push({ t: late(s / per), d: 0.2, n: name, v: amp[ch], p: "drum" }); }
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
var TAIL = { guitar: 0.16, bells: 0.6, pad: 0.35, strings: 0.22, organ: 0.05, flute: 0.08, bass: 0.07, nylon: 0.2, clean: 0.12, dist: 0.05, banjo: 0.12, mandolin: 0.1, harp: 0.5, sitar: 0.3, koto: 0.25, harpsichord: 0.08, fiddle: 0.09, accordion: 0.06, brass: 0.08, sax: 0.08, choir: 0.3, synth: 0.1, pluck: 0.12, chip: 0.02, marimba: 0.2, steelpan: 0.25, pipes: 0.04, upright: 0.09, synthbass: 0.04, sub: 0.08 };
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
var PROGRAM = { piano: 0, epiano: 4, guitar: 25, organ: 16, strings: 48, pad: 89, bells: 14, flute: 73, bass: 33, nylon: 24, clean: 27, dist: 30, banjo: 105, mandolin: 25, harp: 46, sitar: 104, koto: 107, harpsichord: 6, fiddle: 40, accordion: 21, brass: 61, sax: 65, choir: 52, synth: 81, pluck: 87, chip: 80, marimba: 12, steelpan: 114, pipes: 109, upright: 32, synthbass: 38, sub: 39 };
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
return { RATE: RATE, INSTRUMENTS: INSTRUMENTS, MORE: MORE, COMP: COMP, LOW: LOW, BEATS: BEATS, STYLES: STYLES, UI: Object.keys(UI), beatOf: beatOf, events: events, lengthBeats: lengthBeats, seconds: seconds, render: render, notes: notes, ui: ui, wavFloat: wavFloat, wav24: wav24, midi: midi, tone: tone, lay: lay, soften: soften, LEVEL: LEVEL, PAN: PAN, TAIL: TAIL, GM: GM, PROGRAM: PROGRAM };
})();
if (typeof module !== "undefined") module.exports = CSY;
