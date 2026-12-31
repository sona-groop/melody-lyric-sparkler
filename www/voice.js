// SPDX-License-Identifier: AGPL-3.0-or-later
// Song Shaker: the singers. A voice is made from numbers: the buzz of the vocal cords goes through five
// filters that move the way a mouth moves, and hiss makes the sounds like S and T. No recordings are used.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SSV = (function () {
"use strict";
var RATE = 48000, FR = 120, TAU = Math.PI * 2;   // the mouth moves in steps of 2.5 milliseconds
// Where the first four filters are for each vowel, for a man's mouth. Two rows: the vowel moves from one to the other.
var VOW = {
  AA: [[730, 1130, 2450]], AE: [[690, 1660, 2450]], AH: [[630, 1220, 2450]], AO: [[570, 860, 2450]], EH: [[550, 1780, 2500]], ER: [[480, 1330, 1680]], IH: [[410, 1950, 2560]], IY: [[290, 2260, 2980]], UH: [[450, 1080, 2280]], UW: [[320, 940, 2250]],
  EY: [[490, 1950, 2580], [330, 2200, 2800]], AY: [[730, 1180, 2450], [400, 2000, 2600]], OW: [[520, 930, 2400], [380, 830, 2300]], AW: [[720, 1200, 2450], [420, 950, 2300]], OY: [[550, 880, 2400], [400, 1950, 2550]]
};
// Consonants: k the kind, d how long (seconds), f the filters, v how much voice, z how much hiss, h the hiss [place, width].
var CON = {
  M: { k: "n", d: 0.075, f: [270, 1050, 2200], v: 0.42 }, N: { k: "n", d: 0.07, f: [270, 1650, 2600], v: 0.42 }, NG: { k: "n", d: 0.08, f: [270, 2050, 2700], v: 0.4 },
  L: { k: "l", d: 0.075, f: [340, 1080, 2900], v: 0.5 }, R: { k: "l", d: 0.09, f: [320, 1050, 1450], v: 0.5 }, W: { k: "l", d: 0.075, f: [300, 640, 2200], v: 0.6 }, Y: { k: "l", d: 0.065, f: [275, 2220, 3000], v: 0.6 },
  B: { k: "s", d: 0.06, f: [250, 850, 2200], v: 0.12, z: 0.3, h: [900, 1200], b: 0.008 }, D: { k: "s", d: 0.055, f: [250, 1750, 2700], v: 0.12, z: 0.42, h: [4200, 2600], b: 0.011 }, G: { k: "s", d: 0.06, f: [250, 2000, 2350], v: 0.12, z: 0.4, h: [2100, 900], b: 0.014 },
  P: { k: "s", d: 0.075, f: [300, 850, 2200], v: 0, z: 0.45, h: [1000, 1500], b: 0.012, a: 0.045 }, T: { k: "s", d: 0.07, f: [300, 1750, 2700], v: 0, z: 0.7, h: [4700, 2600], b: 0.018, a: 0.045 }, K: { k: "s", d: 0.075, f: [300, 1950, 2350], v: 0, z: 0.6, h: [2150, 1000], b: 0.02, a: 0.05 },
  CH: { k: "s", d: 0.06, f: [300, 1900, 2650], v: 0, z: 0.75, h: [3100, 1700], b: 0.075 }, JH: { k: "s", d: 0.055, f: [260, 1900, 2650], v: 0.12, z: 0.55, h: [3000, 1700], b: 0.05, bv: 0.3 },
  F: { k: "f", d: 0.1, f: [300, 1000, 2250], v: 0, z: 0.2, h: [6500, 7000] }, TH: { k: "f", d: 0.095, f: [300, 1450, 2550], v: 0, z: 0.17, h: [6800, 5500] }, S: { k: "f", d: 0.11, f: [300, 1750, 2650], v: 0, z: 0.62, h: [7200, 2600] }, SH: { k: "f", d: 0.11, f: [300, 1850, 2600], v: 0, z: 0.72, h: [3200, 1700] },
  V: { k: "f", d: 0.065, f: [270, 1050, 2250], v: 0.42, z: 0.09, h: [6000, 7000] }, DH: { k: "f", d: 0.05, f: [280, 1450, 2550], v: 0.45, z: 0.07, h: [6000, 5500] }, Z: { k: "f", d: 0.085, f: [270, 1750, 2650], v: 0.34, z: 0.34, h: [7200, 2600] }, ZH: { k: "f", d: 0.08, f: [270, 1850, 2600], v: 0.34, z: 0.4, h: [3100, 1700] },
  HH: { k: "h", d: 0.07 },
  // R, L, M, N and NG after a vowel are longer, and part of the vowel's sound.
  "R.": { k: "l", d: 0.17, f: [470, 1300, 1620], v: 0.95 }, "L.": { k: "l", d: 0.14, f: [440, 830, 2750], v: 0.85 }, "M.": { k: "n", d: 0.12, f: [270, 1050, 2200], v: 0.5 }, "N.": { k: "n", d: 0.115, f: [270, 1650, 2600], v: 0.5 }, "NG.": { k: "n", d: 0.13, f: [270, 2050, 2700], v: 0.5 }
};
function coda(list) { return list.map(function (c) { return CON[c + "."] ? c + "." : c; }); }
// mouth: how much smaller than a man's. low, high: the notes that suit the voice. mid: where most of the tune lies.
var SINGERS = [
  { id: "woman", name: "A woman", mouth: 1.14, mid: 61, vib: 0.3, breath: 0.05, soft: 9000, oq: 0.62 },
  { id: "highwoman", name: "A woman with a high voice", mouth: 1.18, mid: 64, vib: 0.36, breath: 0.06, soft: 9000, oq: 0.66 },
  { id: "man", name: "A man", mouth: 1, mid: 51, vib: 0.26, breath: 0.035, soft: 7500, oq: 0.55 },
  { id: "deepman", name: "A man with a deep voice", mouth: 0.92, mid: 47, vib: 0.24, breath: 0.03, soft: 7000, oq: 0.52 },
  { id: "soft", name: "A soft, breathy voice", mouth: 1.12, mid: 59, vib: 0.18, breath: 0.2, soft: 4500, oq: 0.75 }
];
var BY = {}; SINGERS.forEach(function (s) { BY[s.id] = s; });
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
function conLen(list) { return list.reduce(function (s, c) { var x = CON[c]; return s + x.d + (x.b || 0) + (x.a || 0); }, 0); }
// ---- Lays the sounds of one sung line on the clock. notes: { t, d, n, on, v, co } in seconds.
function plan(notes) {
  var seg = [], free = notes.length ? notes[0].t - 0.4 : 0;
  notes.forEach(function (x, i) {
    var next = notes[i + 1], onLen = conLen(x.on), room = Math.max(0.02, x.t - free), sq = Math.min(1, room / Math.max(0.001, onLen)), at = x.t - onLen * sq;
    x.on.forEach(function (c) { at = push(seg, c, at, sq, i, x.v); });
    var nextOn = next ? conLen(next.on) : 0, end = x.t + x.d; if (next) { var gap = next.t - x.t; end = Math.min(end, next.t - Math.min(nextOn, gap * 0.4)); }
    var tail = coda(x.co), co = conLen(tail), len = end - x.t, cs = Math.min(1, len * 0.45 / Math.max(0.001, co)), vEnd = end - co * cs;
    seg.push({ p: x.v, vowel: true, a: x.t, b: vEnd, i: i }); at = vEnd; tail.forEach(function (c) { at = push(seg, c, at, cs, i, x.v); }); free = at;
  });
  return seg;
}
function push(seg, c, at, sq, i, v) {
  var x = CON[c];
  if (x.k === "s") { seg.push({ p: c, part: "hold", a: at, b: at + x.d * sq, i: i, near: v }); at += x.d * sq; seg.push({ p: c, part: "burst", a: at, b: at + x.b * sq, i: i, near: v }); at += x.b * sq; if (x.a) { seg.push({ p: c, part: "breath", a: at, b: at + x.a * sq, i: i, near: v }); at += x.a * sq; } return at; }
  seg.push({ p: c, a: at, b: at + x.d * sq, i: i, near: v }); return at + x.d * sq;
}
// Sings one line. Gives back the sound, and the time (in seconds) at which it starts.
function sing(notes, who, seed) {
  var S = BY[who] || SINGERS[0], seg = plan(notes); if (!seg.length) return { at: 0, b: new Float32Array(0) };
  var start = seg[0].a - 0.03, stop = seg[seg.length - 1].b + 0.12, n = Math.ceil((stop - start) * RATE), out = new Float32Array(n), frames = Math.ceil(n / FR), M = S.mouth;
  var rs = (seed || 1) * 7919 + 13, rnd = function () { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x3fffffff - 1; };
  var f = [500, 1500, 2500, 3400 * Math.sqrt(M), 4300 * Math.sqrt(M)], bw = [70, 90, 130, 260, 350], av = 0, ah = 0, af = 0, hp = 5000, hw = 3000, pitch = Math.log2(hz(notes[0].n)) - 0.06, si = 0, ph = 0, tilt = 0, tilt2 = 0;
  var y1 = [0, 0, 0, 0, 0], y2 = [0, 0, 0, 0, 0], a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0], c = [0, 0, 0, 0, 0], h1 = 0, h2 = 0, ha = 0, hb = 0, hc = 0, drift = 0, dc = 0, dcx = 0, last = 0, wobble = rnd();
  for (var k = 0; k < frames; k++) {
    var t = start + (k * FR) / RATE; while (si < seg.length && t >= seg[si].b) si++;
    var g = si < seg.length && t >= seg[si].a ? seg[si] : null, T = [f[0], f[1], f[2]], wav = 0, wah = 0, waf = 0, quick = 0.13, x = g && !g.vowel ? CON[g.p] : null, wide = 1;
    if (g) {
      if (g.vowel) {
        var V = VOW[g.p], to = V[1], len = g.b - g.a, from = V[0];
        // A long note stays on the first part of a double vowel, and moves at its end.
        var move = to ? Math.max(0, Math.min(1, (t - (g.b - Math.min(0.22, len * 0.55))) / Math.min(0.2, len * 0.5))) : 0;
        T = from.map(function (q, j) { return to ? q + (to[j] - q) * move : q; }); wav = 1; wah = S.breath; quick = 0.16;
      } else if (x.k === "h") { T = (VOW[g.near] || VOW.AH)[0].slice(); wah = 0.55; wav = 0.06; wide = 1.6; }
      else {
        T = x.f.slice(); if (x.k === "s" || x.k === "f") { var N = (VOW[g.near] || VOW.AH)[0]; T[1] = T[1] * 0.65 + N[1] * 0.35; T[2] = T[2] * 0.7 + N[2] * 0.3; }
        if (x.k === "s") { quick = 0.2; if (g.part === "hold") wav = x.v; else if (g.part === "burst") { waf = x.z; wav = x.bv || x.v; } else { wah = 0.5; var N2 = (VOW[g.near] || VOW.AH)[0]; T = N2.slice(); } }
        else { wav = x.v; waf = x.z || 0; } if (x.k === "n") wide = 2;
        if (x.h) { hp = x.h[0]; hw = x.h[1]; }
      }
    }
    // The note: a small slide into it, and a gentle shake when it is long.
    var ni = g ? g.i : si < seg.length ? seg[si].i : notes.length - 1, note = notes[ni], since = t - note.t, want = Math.log2(hz(note.n)); pitch += (want - pitch) * 0.085; drift += (rnd() * 0.004 - drift) * 0.02;
    var vibr = since > 0.28 && note.d > 0.42 ? Math.min(1, (since - 0.28) / 0.35) * S.vib / 12 * Math.sin(TAU * (5.3 + wobble * 0.25) * t) : 0, f0 = Math.pow(2, pitch + vibr + drift);
    T[0] = Math.max(T[0] * (0.55 + 0.45 * M), f0 * 1.06); T[1] *= M; T[2] *= M; T[1] = Math.max(T[1], T[0] + 180); T[2] = Math.max(T[2], T[1] + 250);
    for (var j = 0; j < 3; j++) f[j] += (T[j] - f[j]) * quick;
    if (note.d > 0.3 && g && g.vowel) wav *= 0.88 + 0.12 * Math.min(1, since / 0.12); if (g && g.vowel && si === seg.length - 1) wav *= Math.min(1, Math.max(0, (g.b - t) / 0.12));
    var stopNow = x && x.k === "s"; av += (wav - av) * (stopNow ? 0.35 : 0.2); ah += (wah - ah) * 0.25; af += (waf - af) * (stopNow ? 0.7 : 0.25);
    for (j = 0; j < 5; j++) { var w = bw[j] * (j < 3 ? wide : 1) * (j === 0 ? Math.max(1, f0 / 260) : 1), r = Math.exp(-Math.PI * w / RATE); c[j] = -r * r; b[j] = 2 * r * Math.cos(TAU * f[j] / RATE); a[j] = 1 - b[j] - c[j]; }
    var hr = Math.exp(-Math.PI * hw / RATE); hc = -hr * hr; hb = 2 * hr * Math.cos(TAU * Math.min(hp * Math.sqrt(M), 15000) / RATE); ha = (1 - hr) * 1.5;
    var step = f0 / RATE, oq = S.oq, lp = 1 - Math.exp(-TAU * S.soft / RATE), from0 = k * FR, end = Math.min(n, from0 + FR);
    for (var i = from0; i < end; i++) {
      ph += step; if (ph >= 1) ph -= 1; var u = 0; if (ph < oq) { var q = ph / oq; u = 2 * q - 3 * q * q; }
      // Smooths the corner where the cords close, so high notes do not whistle.
      var d0 = oq - ph; if (d0 >= 0 && d0 < step) u += 0.5 * (1 - d0 / step) * (1 - d0 / step); else if (d0 < 0 && -d0 < step) u -= 0.5 * (1 + d0 / step) * (1 + d0 / step);
      tilt += (u - tilt) * lp; tilt2 += (tilt - tilt2) * Math.min(1, lp * 1.6); var nz = rnd(), e = tilt2 * av + nz * ah * 0.16 * (ph < oq ? 1 : 0.45 + 0.55 * (1 - av));
      for (j = 0; j < 5; j++) { var o = a[j] * e + b[j] * y1[j] + c[j] * y2[j]; y2[j] = y1[j]; y1[j] = o; e = o; }
      var hs = ha * nz + hb * h1 + hc * h2; h2 = h1; h1 = hs; var hiss = hs - last; last = hs; var v = e * 0.42 + hiss * af;
      dc = v - dcx + 0.996 * dc; dcx = v; out[i] = dc;
    }
  }
  even(out, notes, start); return { at: start, b: out };
}
// Makes the loud vowels softer and the soft ones louder, the way a singer does.
function even(b, notes, start) {
  var win = Math.round(0.03 * RATE), m = Math.ceil(b.length / win), lev = new Float32Array(m), i, k; for (k = 0; k < m; k++) { var s = 0, e = Math.min(b.length, (k + 1) * win); for (i = k * win; i < e; i++) s += b[i] * b[i]; lev[k] = Math.sqrt(s / win); }
  var smooth = new Float32Array(m), v = 0; for (k = 0; k < m; k++) { v = lev[k] > v ? lev[k] * 0.5 + v * 0.5 : v * 0.95 + lev[k] * 0.05; smooth[k] = v; }
  var gain = function (k) { var l = smooth[Math.max(0, Math.min(m - 1, k))]; return l < 0.004 ? 1.6 : Math.min(4, Math.pow(0.17 / l, 0.72)); };
  for (i = 0; i < b.length; i++) { var x = i / win, j = Math.floor(x), fr = x - j; b[i] = Math.tanh(b[i] * (gain(j) * (1 - fr) + gain(j + 1) * fr) * 1.1); }
}
return { RATE: RATE, SINGERS: SINGERS, BY: BY, sing: sing, plan: plan, conLen: conLen };
})();
if (typeof module !== "undefined") module.exports = SSV;
