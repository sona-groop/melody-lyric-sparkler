// SPDX-License-Identifier: AGPL-3.0-or-later
// Sparkling Song Studio: the singer Chiaki, a voice made from recordings of a real one (CHiAKi, a DiffSinger voicebank,
// https://chiaki.ch). This file turns the notes and sounds of a line into what her models want. The window runs
// the models: run(model, feeds, keep) gives back a promise of what comes out.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SSN = (function () {
"use strict";
var RATE = 44100, HOP = 512, SEC = HOP / RATE;
// The numbers of the sounds in her models.
var ID = { AP: 1, SP: 2, HH: 187, DH: 43, F: 51, M: 59, TH: 75, Z: 84, ZH: 85, AA: 86, AE: 87, AH: 88, AO: 89, AW: 90, AX: 91, AY: 92, B: 93, CH: 94, D: 95, DR: 96, DX: 97, EH: 98, ER: 99, EY: 100, G: 101, IH: 102, IY: 103, JH: 104, K: 105, L: 106, N: 107, NG: 108, OW: 109, OY: 110, P: 111, R: 112, S: 113, SH: 114, T: 115, TR: 116, UH: 117, UW: 118, V: 119, W: 120, Y: 121 };
var english = function (p) { return p === "AP" || p === "SP" || p === "HH" ? 0 : 3; };
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
function joined(list) { var out = []; list.forEach(function (c) { var l = out.length - 1; if (c === "R" && (out[l] === "T" || out[l] === "D")) out[l] += "R"; else out.push(c); }); return out; }
// notes: { t, d, n, on, v, co } in seconds. Groups of sounds: each begins with a vowel, or with a breath.
function groups(notes) {
  var G = [], lead = 0.55, t0 = notes[0].t - lead;
  G.push({ p: ["SP"], t: t0, n: notes[0].n }); G.push({ p: ["AP"].concat(joined(notes[0].on)), t: t0 + 0.12, n: notes[0].n });
  notes.forEach(function (x, i) {
    var next = notes[i + 1], end = x.t + x.d, g = { p: [x.v].concat(joined(x.co)), t: x.t, n: x.n, note: true }; G.push(g);
    if (!next) G.push({ p: ["SP"], t: end, n: x.n });
    else if (next.t - end > 0.18) G.push({ p: ["SP"].concat(joined(next.on)), t: end, n: next.n }); else g.p = g.p.concat(joined(next.on));
  });
  var last = notes[notes.length - 1], stop = last.t + last.d + 0.3;
  G.forEach(function (g, i) { g.a = Math.round((g.t - t0) / SEC); }); G.forEach(function (g, i) { g.len = Math.max(g.p.length, (i + 1 < G.length ? G[i + 1].a : Math.round((stop - t0) / SEC)) - g.a); });
  return { t0: t0, list: G };
}
var ints = function (a) { return ["i", [1, a.length], a]; }, floats = function (a) { return ["f", [1, a.length], a]; }, fill = function (n, v) { var a = new Array(n); for (var i = 0; i < n; i++) a[i] = v; return a; };
// Gives back a promise of { at, b }, at 48000 numbers a second, like the built-in singers.
function sing(run, notes, how) {
  how = how || {}; var g = groups(notes), tok = [], lang = [], midi = [], div = [], wlen = [], ph, frames = 0, base = [], f0, tension, breath;
  g.list.forEach(function (x) { div.push(x.p.length); wlen.push(x.len); frames += x.len; x.p.forEach(function (p) { tok.push(ID[p]); lang.push(english(p)); midi.push(Math.round(x.n)); }); for (var i = 0; i < x.len; i++) base.push(x.n); });
  return run("linguistic-dur", { tokens: ints(tok), languages: ints(lang), word_div: ints(div), word_dur: ints(wlen) }, { encoder_out: "e", x_masks: "m" }).then(function () {
    return run("dur", { encoder_out: ["ref", "e"], x_masks: ["ref", "m"], ph_midi: ints(midi), spk_embed: ["emb", tok.length] });
  }).then(function (o) {
    var k = 0; ph = []; g.list.forEach(function (x) {
      var d = x.p.map(function (p, i) { return Math.max(1, o.ph_dur_pred[k + i]); }), sum = 0, at = 0, was = 0; k += x.p.length;
      d.forEach(function (v) { sum += v; }); d.forEach(function (v, i) { at += v * x.len / sum; var e = i === d.length - 1 ? x.len : Math.max(was + 1, Math.min(x.len - (d.length - 1 - i), Math.round(at))); ph.push(e - was); was = e; });
    });
    return run("linguistic-pitch", { tokens: ints(tok), languages: ints(lang), ph_dur: ints(ph) }, { encoder_out: "e" });
  }).then(function () {
    return run("pitch", { encoder_out: ["ref", "e"], ph_dur: ints(ph), note_midi: floats(g.list.map(function (x) { return x.n; })), note_dur: ints(wlen), pitch: floats(base), expr: floats(fill(frames, 1)), retake: ["b", [1, frames], fill(frames, 1)], spk_embed: ["emb", frames], steps: ["i", [], [how.pitch || 10]] });
  }).then(function (o) {
    f0 = Array.prototype.slice.call(o.pitch_pred); return run("linguistic-variance", { tokens: ints(tok), languages: ints(lang), ph_dur: ints(ph) }, { encoder_out: "e" });
  }).then(function () {
    return run("variance", { encoder_out: ["ref", "e"], ph_dur: ints(ph), pitch: floats(f0), breathiness: floats(fill(frames, 0)), tension: floats(fill(frames, 0)), retake: ["b", [1, frames, 2], fill(frames * 2, 1)], spk_embed: ["emb", frames], steps: ["i", [], [how.variance || 20]] });
  }).then(function (o) {
    tension = Array.prototype.slice.call(o.tension_pred); breath = Array.prototype.slice.call(o.breathiness_pred); f0 = f0.map(hz);
    return run("acoustic", { tokens: ints(tok), languages: ints(lang), durations: ints(ph), f0: floats(f0), tension: floats(tension), breathiness: floats(breath), gender: floats(fill(frames, how.gender || 0)), velocity: floats(fill(frames, 1)), spk_embed: ["emb", frames], depth: ["f", [], [0.3]], steps: ["i", [], [how.steps || 10]] }, { mel: "mel" });
  }).then(function () { return run("vocoder", { mel: ["ref", "mel"], f0: floats(f0) }); }).then(function (o) { return { at: g.t0, b: resample(o.waveform, RATE, 48000), ph: ph, tok: tok }; });
}
// From one number of samples a second to another, with a short window of a sinc.
function resample(x, from, to) {
  if (from === to) return x; var r = from / to, n = Math.floor(x.length / r), out = new Float32Array(n), W = 12, cut = Math.min(1, to / from) * 0.95, N = 512, tab = new Float32Array((W + 1) * N + 2), i;
  for (i = 0; i < tab.length; i++) { var u = i / N, s = u === 0 ? cut : Math.sin(Math.PI * u * cut) / (Math.PI * u); tab[i] = u >= W ? 0 : s * (0.5 + 0.5 * Math.cos(Math.PI * u / W)); }
  for (i = 0; i < n; i++) { var p = i * r, k = Math.floor(p), y = 0; for (var j = Math.max(0, k - W + 1); j <= Math.min(x.length - 1, k + W); j++) { var q = Math.abs(p - j) * N, h = q | 0; y += x[j] * (tab[h] + (tab[h + 1] - tab[h]) * (q - h)); } out[i] = y; }
  return out;
}
return { RATE: RATE, ID: ID, groups: groups, sing: sing, resample: resample };
})();
if (typeof module !== "undefined") module.exports = SSN;
