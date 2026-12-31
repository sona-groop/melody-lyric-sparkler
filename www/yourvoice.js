// SPDX-License-Identifier: AGPL-3.0-or-later
// Sparkling Song Studio: your own voice. A line that you read aloud is laid on the clock of the song and moved to the notes
// of the tune, and it stays your voice. A song that you sing is put on the beat. Nothing here uses the internet.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SSY = (function () {
"use strict";
var RATE = 48000, TAU = Math.PI * 2, LOW = 16000, HOP = 160, WIN = 400, NB = 24, NC = 13;
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); }, note = function (f) { return 69 + 12 * Math.log2(f / 440); };
function fft(re, im) {
  var n = re.length, i, j = 0, k, len; for (i = 1; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (len = 2; len <= n; len <<= 1) { var h = len >> 1, a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a); for (i = 0; i < n; i += len) { var cr = 1, ci = 0; for (k = 0; k < h; k++) { var p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; var c2 = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = c2; } } }
}
// Takes away the rumble under a voice, and what the microphone adds to every number.
function clean(x) { var out = new Float32Array(x.length), a = 0, was = 0, k = 1 - TAU * 65 / RATE; for (var i = 0; i < x.length; i++) { a = k * (a + x[i] - was); was = x[i]; out[i] = a; } return out; }
function lower(x) { var r = RATE / LOW, n = Math.floor(x.length / r), y = new Float32Array(n); for (var i = 0; i < n; i++) { var c = i * r, s = 0, w = 0; for (var j = -5; j <= 5; j++) { var g = 1 - Math.abs(j) / 6, v = x[c + j]; if (v !== undefined) { s += v * g; w += g; } } y[i] = w ? s / w : 0; } return y; }
// How loud each hundredth of a second is, and where the voice begins and ends.
function levels(x) { var h = RATE / 100, n = Math.floor(x.length / h), l = new Float32Array(n); for (var i = 0; i < n; i++) { var s = 0; for (var j = i * h; j < (i + 1) * h; j++) s += x[j] * x[j]; l[i] = Math.sqrt(s / h); } return l; }
function span(x) {
  var l = levels(x), s = Array.prototype.slice.call(l).sort(function (a, b) { return a - b; }), floor = s[Math.floor(s.length * 0.1)] || 0, top = s[Math.floor(s.length * 0.97)] || 0, lim = Math.max(0.0025, floor * 2.5, top * 0.06), a = -1, b = -1, run = 0; if (top < 0.004 || lim > top * 0.7) return null;
  for (var i = 0; i < l.length; i++) { if (l[i] > lim) { run++; if (run >= 4) { if (a < 0) a = i - run + 1; b = i; } } else run = 0; }
  return a < 0 || b - a < 12 ? null : { a: Math.max(0, a - 6) / 100, b: Math.min(l.length, b + 10) / 100, top: top, floor: floor };
}
// ---- The pitch of a voice, every 5 milliseconds. 0 where there is no tone, as in S and T.
function pitch(x, lo, hi) {
  var y = lower(x), hop = LOW / 200, n = Math.floor(y.length / hop), f = new Float32Array(n), minL = Math.floor(LOW / (hi || 500)), maxL = Math.ceil(LOW / (lo || 65)), W = 480, i, k, L, cand = [];
  for (i = 0; i < n; i++) {
    var at = i * hop - (W + maxL) / 2 | 0, e = 0, best = []; if (at < 0 || at + W + maxL >= y.length) { cand.push([]); continue; }
    for (k = 0; k < W; k++) e += y[at + k] * y[at + k]; if (e / W < 1e-7) { cand.push([]); continue; }
    var e2 = 0, r = new Float32Array(maxL + 2); for (k = 0; k < W; k++) e2 += y[at + minL - 1 + k] * y[at + minL - 1 + k];
    for (L = minL - 1; L <= maxL; L++) { var s = 0; for (k = 0; k < W; k += 2) s += y[at + k] * y[at + k + L]; r[L] = 2 * s / Math.sqrt(e * e2 + 1e-12); e2 += y[at + L + W] * y[at + L + W] - y[at + L] * y[at + L]; }
    for (L = minL; L < maxL; L++) if (r[L] > 0.45 && r[L] >= r[L - 1] && r[L] > r[L + 1]) { var d = (r[L + 1] - r[L - 1]) / (2 * (2 * r[L] - r[L - 1] - r[L + 1]) + 1e-9); best.push([L + d, r[L] - 0.0006 * L]); }
    best.sort(function (p, q) { return q[1] - p[1]; }); cand.push(best.slice(0, 5));
  }
  // The smoothest way through all the possible pitches.
  var cost = [], from = [], prev = [[0, 0]]; for (i = 0; i < n; i++) { var opts = [[0, 0.5]].concat(cand[i].map(function (c) { return [Math.log2(c[0]), 1 - c[1]]; })), cs = [], fr = []; opts.forEach(function (o) { var b = 1e9, bi = 0; prev.forEach(function (p, pi) { var j = p[0] && o[0] ? Math.min(0.9, Math.abs(p[0] - o[0]) * 3) : p[0] || o[0] ? 0.14 : 0, c = p[1] + j; if (c < b) { b = c; bi = pi; } }); cs.push([o[0], b + o[1]]); fr.push(bi); }); cost.push(cs); from.push(fr); prev = cs; }
  if (!n) return f; var z = 0; prev.forEach(function (p, pi) { if (p[1] < prev[z][1]) z = pi; }); for (i = n - 1; i >= 0; i--) { var c0 = cost[i][z][0]; f[i] = c0 ? LOW / Math.pow(2, c0) : 0; z = from[i][z]; } return f;
}
function middle(f) { var v = Array.prototype.filter.call(f, function (x) { return x > 0; }).sort(function (a, b) { return a - b; }); return v.length > 8 ? v[v.length >> 1] : 0; }
// ---- What each moment sounds like, in a few numbers, to compare two voices that say the same words.
var bank = null;
function shape(x) {
  if (!bank) { bank = []; var mel = function (f) { return 2595 * Math.log10(1 + f / 700); }, un = function (m) { return 700 * (Math.pow(10, m / 2595) - 1); }, p = []; for (var i = 0; i < NB + 2; i++) p.push(un(mel(120) + (mel(7200) - mel(120)) * i / (NB + 1)) * 512 / LOW); for (i = 0; i < NB; i++) { var w = []; for (var k = Math.ceil(p[i]); k < p[i + 2]; k++) w.push([k, k < p[i + 1] ? (k - p[i]) / (p[i + 1] - p[i]) : (p[i + 2] - k) / (p[i + 2] - p[i + 1])]); bank.push(w); } }
  var y = lower(x), n = Math.max(1, Math.floor((y.length - WIN) / HOP)), F = [], j, c;
  for (var t = 0; t < n; t++) { var re = new Float32Array(512), im = new Float32Array(512); for (j = 1; j < WIN; j++) re[j] = (y[t * HOP + j] - 0.95 * y[t * HOP + j - 1]) * (0.5 - 0.5 * Math.cos(TAU * j / WIN)); fft(re, im); var e = bank.map(function (w) { var s = 0; w.forEach(function (q) { s += q[1] * (re[q[0]] * re[q[0]] + im[q[0]] * im[q[0]]); }); return Math.log(s + 1e-7); }), v = new Float32Array(NC); for (c = 0; c < NC; c++) { var s = 0; for (j = 0; j < NB; j++) s += e[j] * Math.cos(Math.PI * c * (j + 0.5) / NB); v[c] = s; } F.push(v); }
  for (c = 0; c < NC; c++) { var m = 0, d = 0; F.forEach(function (v) { m += v[c]; }); m /= n; F.forEach(function (v) { d += (v[c] - m) * (v[c] - m); }); d = Math.sqrt(d / n) + 1e-6; F.forEach(function (v) { v[c] = (v[c] - m) / d * (c === 0 ? 1.6 : c < 7 ? 1 : 0.6); }); }
  return F.map(function (v, i) { var a = F[Math.max(0, i - 2)], b = F[Math.min(n - 1, i + 2)], o = new Float32Array(NC * 2); for (var c = 0; c < NC; c++) { o[c] = v[c]; o[NC + c] = (b[c] - a[c]) * 0.7; } return o; });
}
// Which moment of B belongs to each moment of A: the cheapest way through both.
function match(A, B) {
  var n = A.length, m = B.length, D = [], P = [], i, j; function dist(a, b) { var s = 0; for (var k = 0; k < a.length; k++) { var d = a[k] - b[k]; s += d * d; } return Math.sqrt(s); }
  for (i = 0; i < n; i++) { var r = new Float32Array(m).fill(1e9), p = new Uint8Array(m); for (j = 0; j < m; j++) { if (Math.abs(j / m - i / n) > 0.35) continue; var d = dist(A[i], B[j]); if (!i && !j) { r[j] = d; continue; } var a = i && j ? D[i - 1][j - 1] + d * 1.6 : 1e9, b = i ? D[i - 1][j] + d + 0.5 : 1e9, c = j ? r[j - 1] + d + 0.5 : 1e9; if (a <= b && a <= c) { r[j] = a; p[j] = 1; } else if (b <= c) { r[j] = b; p[j] = 2; } else { r[j] = c; p[j] = 3; } } D.push(r); P.push(p); }
  var to = new Float32Array(n), cnt = new Float32Array(n), score = D[n - 1][m - 1] / (n + m); i = n - 1; j = m - 1; while (i >= 0 && j >= 0) { to[i] += j; cnt[i]++; var q = P[i][j]; if (!i && !j) break; if (q === 1) { i--; j--; } else if (q === 2) i--; else if (q === 3) j--; else break; } for (i = 0; i < n; i++) to[i] = cnt[i] ? to[i] / cnt[i] : i ? to[i - 1] : 0; return { to: to, score: score };
}
// The same words, said by the app at the speed of talking. This is only used to find the words in your voice.
function spoken(notes, f, secs) {
  var t = 0.5, out = notes.map(function (z, i) { var next = notes[i + 1], len = (z.v.length && /^(AY|AW|OY|EY|OW)$/.test(z.v) ? 0.17 : 0.13) + SSV.conLen(z.co) * 0.8 + (next ? SSV.conLen(next.on) * 0.8 : 0.1), o = { t: t, d: len, n: f, on: z.on, v: z.v, co: z.co }; t += len; return o; });
  var k = secs ? clamp((secs - 0.1) / (t - 0.5), 0.7, 2.2) : 1; out.forEach(function (o) { o.t = 0.5 + (o.t - 0.5) * k; o.d *= k; }); return out;
}
// Finds every sound of the line in the recording. Gives back the same list as SSV.plan, with the times in your voice.
function find(x, notes) {
  var sp = span(x); if (!sp) return null; var cut = x.subarray(Math.round(sp.a * RATE), Math.round(sp.b * RATE)), f = pitch(cut), mid = middle(f), say = spoken(notes, clamp(note(mid || 150), 40, 62), sp.b - sp.a), seg = SSV.plan(say), ref = SSV.sing(say, mid > 165 ? "woman" : "man", 3), a0 = Math.max(0, seg[0].a - ref.at - 0.06), a1 = Math.min(ref.b.length / RATE, seg[seg.length - 1].b - ref.at + 0.1), rb = ref.b.subarray(Math.round(a0 * RATE), Math.round(a1 * RATE));
  var M = match(shape(rb), shape(cut)), at = function (t) { var i = (t - ref.at - a0) * 100 - 1.25, k = clamp(Math.floor(i), 0, M.to.length - 1), q = clamp(i - k, 0, 1); return sp.a + (M.to[k] * (1 - q) + M.to[Math.min(M.to.length - 1, k + 1)] * q + 1.25) / 100; };
  var out = seg.map(function (s) { return { p: s.p, vowel: !!s.vowel, part: s.part, i: s.i, a: at(s.a), b: at(s.b) }; }), was = sp.a; out.forEach(function (s) { s.a = Math.max(was, s.a); s.b = Math.max(s.a + 0.004, s.b); was = s.b; }); out[0].a = Math.min(out[0].a, sp.a + 0.05); var last = out[out.length - 1]; last.b = Math.max(last.b, sp.b - 0.05);
  return { seg: out, mid: mid, score: M.score, a: sp.a, b: sp.b };
}
// ---- The way from the clock of the song to the clock of the recording, for every sound of the line.
function road(from, to) {
  // from: sounds in your voice; to: the same sounds in the song. A long note stays in the middle of the vowel.
  var R = []; to.forEach(function (s, k) { var y = from[k], d = s.b - s.a, l = y.b - y.a; if (y.vowel && d > l * 1.3) { var e = l * 0.36, w = Math.min(d * 0.4, e); R.push([s.a, y.a]); R.push([s.a + w, y.a + e]); R.push([s.b - w, y.b - e]); } else R.push([s.a, y.a]); R.push([s.b, y.b]); });
  R.sort(function (a, b) { return a[0] - b[0]; }); var k = 0; return function (t) { if (t <= R[0][0]) return R[0][1] - (R[0][0] - t); if (t >= R[R.length - 1][0]) return R[R.length - 1][1] + t - R[R.length - 1][0]; while (k > 0 && R[k][0] > t) k--; while (k < R.length - 2 && R[k + 1][0] <= t) k++; var a = R[k], b = R[k + 1], w = b[0] - a[0]; return w > 1e-6 ? a[1] + (b[1] - a[1]) * (t - a[0]) / w : b[1]; };
}
// The tune as a line: it slides from note to note, and a long note shakes a little. seg: the sounds in the song.
function line(notes, seg, start, secs, step) {
  var n = Math.ceil(secs / step), out = new Float32Array(n), p = notes[0].n - 0.7, si = 0, k = 1 - Math.exp(-step / 0.03); for (var i = 0; i < n; i++) { var t = start + i * step; while (si < seg.length - 1 && t >= seg[si].b) si++; var z = notes[seg[si].i], since = t - z.t; p += (z.n - p) * k; out[i] = p + (since > 0.3 && z.d > 0.45 ? Math.min(1, (since - 0.3) / 0.4) * 0.28 * Math.sin(TAU * 5.4 * t) : 0); } return out;
}
// ---- Your voice at another speed and pitch, made of small pieces of the recording. way(t): song time to recording time.
function marks(x, f) {
  var out = [], t = 0, end = x.length, i; while (t < end) { var k = Math.min(f.length - 1, Math.round(t / RATE * 200)), p = f[k]; if (!p) { out.push([t, 0]); t += 240; continue; } var per = RATE / p, was = out.length ? out[out.length - 1] : null, want = was && was[1] ? was[0] + per : t, r = was && was[1] ? per * 0.2 : per * 0.6, best = -1e9, bi = want; for (i = Math.max(0, Math.round(want - r)); i < Math.min(end, want + r); i++) { var s = x[i] + 0.5 * ((x[i - 3] || 0) + (x[i + 3] || 0)); s -= Math.abs(i - want) / per * 0.02; if (s > best) { best = s; bi = i; } } out.push([bi, per]); t = bi + per; }
  return out;
}
function pieces(x, f, way, tune, start, secs, step) {
  var M = marks(x, f), n = Math.ceil(secs * RATE), out = new Float32Array(n), sum = new Float32Array(n), t = 0, k = 0, seed = 7, rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff - 0.5; };
  while (t < n) {
    var at = way(start + t / RATE) * RATE; while (k < M.length - 1 && M[k + 1][0] <= at) k++; while (k > 0 && M[k][0] > at) k--; var a = M[k], b = M[Math.min(M.length - 1, k + 1)], voiced = a[1] && b[1], q = b[0] > a[0] ? clamp((at - a[0]) / (b[0] - a[0]), 0, 1) : 0, per, gap;
    if (at < -RATE * 0.05 || at > x.length) { t += 240; continue; }
    if (voiced) { per = Math.min(a[1], 900); gap = RATE / hz(tune[Math.min(tune.length - 1, Math.floor(t / RATE / step))]); lay(a[0], Math.min(per, 900), t, 1 - q); if (q > 0.02) lay(b[0], Math.min(b[1], 900), t, q); t += gap; }
    else { var c = Math.round(at + rnd() * 200); lay(c, 240, t, 1); t += 240; }
  }
  function lay(c, w, t0, g) { w = Math.round(w); c = Math.round(c); t0 = Math.round(t0); for (var i = -w; i < w; i++) { var j = t0 + i; if (j < 0 || j >= n) continue; var v = x[c + i]; if (v === undefined) continue; var h = (0.5 + 0.5 * Math.cos(Math.PI * i / w)) * g; out[j] += v * h; sum[j] += h; } }
  for (var i = 0; i < n; i++) if (sum[i] > 1) out[i] /= sum[i]; return out;
}
// ---- What the music voice maker (a vocoder) wants: 128 loudnesses for every 512 numbers, at 44100 a second.
var fb = null;
function mel(x44, times) {
  var N = 2048, B = 128, i, k; if (!fb) { var toM = function (f) { return f < 1000 ? f * 3 / 200 : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27); }, un = function (m) { return m < 15 ? m * 200 / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)); }, p = []; for (i = 0; i < B + 2; i++) p.push(un(toM(40) + (toM(16000) - toM(40)) * i / (B + 1))); fb = []; for (i = 0; i < B; i++) { var w = [], nrm = 2 / (p[i + 2] - p[i]); for (k = 0; k <= N / 2; k++) { var f = k * 44100 / N, v = Math.min((f - p[i]) / (p[i + 1] - p[i]), (p[i + 2] - f) / (p[i + 2] - p[i + 1])); if (v > 0) w.push([k, v * nrm]); } fb.push(w); } }
  var out = new Float32Array(times.length * B); for (var t = 0; t < times.length; t++) { var re = new Float32Array(N), im = new Float32Array(N), c = Math.round(times[t] * 44100) - N / 2; for (i = 0; i < N; i++) re[i] = (x44[c + i] || 0) * (0.5 - 0.5 * Math.cos(TAU * i / N)); fft(re, im); for (var b = 0; b < B; b++) { var s = 0, l = fb[b]; for (i = 0; i < l.length; i++) { k = l[i][0]; s += l[i][1] * Math.sqrt(re[k] * re[k] + im[k] * im[k]); } out[t * B + b] = Math.log(Math.max(1e-5, s)); } } return out;
}
// Your voice reads a line, and here it sings that line. run: the models, when they are there. Gives a promise of { at, b }.
function sing(x, found, notes, run) {
  var to = SSV.plan(notes), way = road(found.seg, to), start = to[0].a - 0.08, secs = to[to.length - 1].b + 0.15 - start, b;
  var done = function (b) { var fade = 0.04 * RATE, n = b.length; for (var i = 0; i < fade && i < n; i++) { b[i] *= i / fade; b[n - 1 - i] *= i / fade; } SSV.even(b); return { at: start, b: b }; };
  if (!run) { b = pieces(x, pitch(x), way, line(notes, to, start, secs, 0.002), start, secs, 0.002); return Promise.resolve(done(b)); }
  var step = 512 / 44100, F = line(notes, to, start, secs, step), T = []; for (var i = 0; i < F.length; i++) { T.push(way(start + i * step)); F[i] = hz(F[i]); }
  return run("vocoder", { mel: ["f", [1, F.length, 128], mel(SSN.resample(x, RATE, 44100), T)], f0: ["f", [1, F.length], F] }).then(function (o) { return done(SSN.resample(o.waveform, 44100, RATE)); });
}
// ---- A song that you sang while the band played. lines: the notes of every line, in seconds. rec: { at, shift, tune }.
// at: the second of the recording at which the song began. shift: how much later your voice must come, in seconds.
function sung(x, lines, rec, env) {
  x = clean(x); var lev = levels(x), s = Array.prototype.slice.call(lev).sort(function (a, b) { return a - b; }), floor = s[Math.floor(s.length * 0.1)] || 0, at = -rec.at + beat(lev, lines, rec.at) + (rec.shift || 0), out = x, i = 0;
  // Between the lines the room is quiet.
  var g = 1, lim = Math.max(0.002, floor * 2), hold = 0, h = RATE / 100; out = new Float32Array(x.length); for (var k = 0; k < x.length; k++) { var j = Math.floor(k / h); if ((lev[j + 3] || 0) > lim || (lev[j] || 0) > lim) hold = RATE * 0.15; else if (hold > 0) hold--; g += ((hold > 0 ? 1 : 0.06) - g) * 0.0015; out[k] = x[k] * g; }
  if (!rec.tune) { SSV.even(out); return Promise.resolve({ at: at, b: out }); }
  function next() {
    if (!env.going()) return Promise.resolve(null); if (i >= lines.length) { SSV.even(out); return Promise.resolve({ at: at, b: out }); } env.progress(i / lines.length);
    var n = lines[i++], last = n[n.length - 1], a = Math.max(0, n[0].t - 0.35), b = last.t + last.d + 0.25, from = Math.max(0, Math.round((a - at) * RATE)), to = Math.min(x.length, Math.round((b - at) * RATE)); if (to - from > RATE * 0.5) nearer(out.subarray(from, to), n, at + from / RATE);
    return env.rest().then(next);
  }
  return next();
}
// Moves what you sang to the notes of the tune, in the octave where you sing, and keeps a little of your own way.
function nearer(x, notes, start) {
  var f = pitch(x), n = f.length, step = 1 / 200, off = [], k = 0, tune = new Float32Array(n + 2), i, want = function (t) { while (k < notes.length - 1 && t >= notes[k + 1].t - 0.04) k++; while (k > 0 && t < notes[k].t - 0.04) k--; return notes[k].n; };
  for (i = 0; i < n; i++) if (f[i]) off.push(note(f[i]) - want(start + i * step)); if (off.length < 30) return; off.sort(function (a, b) { return a - b; }); var oct = 12 * Math.round(off[off.length >> 1] / 12), slow = 0, p = 0;
  for (i = 0; i < n; i++) { var w = want(start + i * step) + oct, d = f[i] ? note(f[i]) - w : slow; slow += (d - slow) * 0.03; if (!p) p = w; p += (w - p) * 0.12; tune[i] = p + clamp(d - slow, -0.6, 0.6) * 0.6; } tune[n] = tune[n + 1] = tune[n - 1] || 60;
  var y = pieces(x, f, function (t) { return t; }, tune, 0, x.length / RATE, step), fade = 0.01 * RATE; for (i = 0; i < x.length; i++) { var g = Math.min(1, i / fade, (x.length - 1 - i) / fade); x[i] = x[i] * (1 - g) + (y[i] || 0) * g; }
}
// How far your singing as a whole is before or after the beat, in seconds, when that is clear.
function beat(lev, lines, at) {
  var rise = new Float32Array(lev.length), all = [], R = 30, best = 0, bi = 0, sum = 0, i, d; for (i = 3; i < lev.length; i++) rise[i] = Math.max(0, Math.log(lev[i] + 0.002) - Math.log(lev[i - 3] + 0.002)); lines.forEach(function (l) { l.forEach(function (z, k) { all.push([Math.round((z.t + at) * 100), k ? 1 : 2]); }); });
  for (d = -R; d <= R; d++) { var s = 0; all.forEach(function (o) { for (var j = -3; j <= 1; j++) s += o[1] * (rise[o[0] + d + j] || 0); }); s *= 1 - 0.3 * Math.abs(d) / R; sum += s; if (s > best) { best = s; bi = d; } } return best > 1.25 * sum / (2 * R + 1) ? -bi / 100 : 0;
}
// ---- Listens to one line: say feed(numbers) with what the microphone hears, 48000 a second. It answers "", "done" or "quiet".
function ear() {
  var E = { secs: 0, heard: false }, floor = 1, still = 0, loud = 0, part = [], h = RATE / 50; E.feed = function (x) {
    for (var i = 0; i < x.length; i++) { part.push(x[i]); if (part.length < h) continue; var m = 0, s = 0; part.forEach(function (v) { m += v; }); m /= h; part.forEach(function (v) { s += (v - m) * (v - m); }); var l = Math.sqrt(s / h); part = []; E.secs += 0.02; if (E.secs > 0.1) floor = Math.min(floor * 1.002, Math.max(l, 0.0004)); if (l > Math.max(0.005, floor * 3.5)) { loud += 0.02; if (loud > 0.12) E.heard = true; still = 0; } else { still += 0.02; if (still > 0.2) loud = 0; } }
    return E.heard && still > 1.1 || E.secs > 20 ? E.heard ? "done" : "quiet" : !E.heard && E.secs > 7 ? "quiet" : "";
  }; return E;
}
// Is there a voice in this recording, and how high is it?
function check(x) { x = clean(x); var sp = span(x); if (!sp) return { ok: false }; var m = middle(pitch(x.subarray(Math.round(sp.a * RATE), Math.round(sp.b * RATE)))); return { ok: true, mid: m ? Math.round(note(m) * 10) / 10 : 0 }; }
// A recording as a WAV file with 16 bits, and back.
function pack(x) { var b = new Uint8Array(44 + x.length * 2), v = new DataView(b.buffer), w = function (p, s) { for (var i = 0; i < 4; i++) b[p + i] = s.charCodeAt(i); }; w(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, x.length * 2, true); for (var i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.round(clamp(x[i], -1, 1) * 32767), true); return b; }
function unpack(b) { if (!b || b.length < 46) return null; var v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = (b.length - 44) >> 1, x = new Float32Array(n); for (var i = 0; i < n; i++) x[i] = v.getInt16(44 + i * 2, true) / 32768; return x; }
return { RATE: RATE, sung: sung, nearer: nearer, beat: beat, ear: ear, check: check, pack: pack, unpack: unpack, clean: clean, span: span, levels: levels, pitch: pitch, middle: middle, note: note, find: find, sing: sing, match: match, shape: shape };
})();
if (typeof module !== "undefined") module.exports = SSY;
