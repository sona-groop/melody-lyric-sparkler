// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler: writes the music. It finds the strong syllables of every line, puts them on the strong beats,
// makes a tune over the chords, and then the band and the singer play it all into one sound.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SST = (function () {
"use strict";
var T = CST, Y = CSY, RATE = Y.RATE, clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
var STYLES = SSG.STYLES;
// The style of a song: one of the list, or a name that was typed.
var BY = SSG.BY, styleOf = function (M) { return M.genre ? SSG.find(M.genre) : BY[M.style] || STYLES[0]; };
var NOBODY = [["flute", "Nobody. A flute plays the tune, so I can sing"], ["none", "Nobody, and no tune. Only the band"]];
// ---- Where the syllables of a line go. Places are half beats from the start of the line; -2 is one beat early.
function strength(p, meter) { if (p < 0) return p % 2 ? 0.2 : 0.7; if (meter === 3) { var q = p % 6; return q === 0 ? 2 : q % 2 ? 0.1 : 0.9; } var b = p % 8; return b === 0 ? 2 : b === 4 ? 1.8 : b % 2 ? 0.25 : 1.15; }
function place(sy, meter, prev) {
  var n = sy.length, total = meter === 3 ? 24 : 16, last = meter === 3 ? 18 : 12, first = -2, W = last - first + 1, INF = 1e9, best = [], from = [], ideal = clamp((last - 1) / Math.max(1, n), 1, meter === 3 ? 3 : 2.4), i, p, g;
  for (i = 0; i < n; i++) { best.push([]); from.push([]); for (p = 0; p < W; p++) { best[i].push(INF); from[i].push(-1); } }
  for (p = 0; p < W; p++) { var at = p + first; if (at <= 6) best[0][p] = cost(0, at) + (at < 0 ? 0.35 + (prev ? 0.25 : 0) : at * 0.5); }
  function cost(i, at) { var d = sy[i].w - strength(at, meter); return d * d * (sy[i].w > 1.4 || d > 0 ? 1 : 0.55); }
  for (i = 1; i < n; i++) for (p = i; p < W; p++) for (g = 1; g <= (meter === 3 ? 8 : 6) && p - g >= 0; g++) { var c = best[i - 1][p - g]; if (c >= INF) continue; c += cost(i, p + first) + 0.3 * (g - ideal) * (g - ideal) * (g > ideal ? 1 : 0.8) + (!sy[i].first && g > 2 ? 1.2 * (g - 2) : 0); if (c < best[i][p]) { best[i][p] = c; from[i][p] = g; } }
  var end = -1, low = INF; for (p = 0; p < W; p++) { var at2 = p + first, z = best[n - 1][p] + Math.abs(at2 - (meter === 3 ? 16 : 10)) * 0.3; if (z < low) { low = z; end = p; } }
  if (end < 0) return null; var out = []; for (i = n - 1, p = end; i >= 0; i--) { out.unshift(p + first); p -= from[i][p]; } return { at: out, total: total };
}
// Too many words for one line of music: part it in two at a comma or in the middle.
function parts(text) {
  var sy = SSW.line(text), most = 13; if (sy.length <= most) return sy.length ? [{ text: text, sy: sy }] : [];
  var ws = text.split(" "), best = -1, low = 1e9; for (var i = 1; i < ws.length; i++) { var a = SSW.count(ws.slice(0, i).join(" ")), d = Math.abs(a - sy.length / 2) - (/[,;.!?]$/.test(ws[i - 1]) ? 3 : 0); if (a > 0 && a < sy.length && d < low) { low = d; best = i; } }
  if (best < 0) { return [{ text: text, sy: sy.slice(0, most) }]; } return parts(ws.slice(0, best).join(" ")).concat(parts(ws.slice(best).join(" ")));
}
// ---- The tune: one row of notes for each line of a verse, a chorus and a bridge. Each verse has the same tune.
function pcs(c) { return T.KIND[c.kind].iv.map(function (x) { return T.mod(c.root + x, 12); }); }
function near(list, want, not) { var best = null, d = 1e9; for (var n = Math.floor(want) - 7; n <= want + 7; n++) if (list.indexOf(T.mod(n, 12)) >= 0) { var e = Math.abs(n - want) + (n === not ? 0.6 : 0); if (e < d) { d = e; best = n; } } return best; }
function tuneRows(kind, chords, o, rnd) {
  var S = o.style, steps = S.meter === 3 ? 24 : 16, per = steps / 4, half = S.meter === 3 ? 6 : 4, scale = (S.scale || T.MODES[S.mode].s).map(function (x) { return T.mod(x + o.key, 12); });
  var mid = o.mid + { verse: -2, pre: 0, chorus: 2, bridge: 1, outro: 0 }[kind], shapes = [[0, 2, 3, 0], [0, 3, 1, -2], [2, 0, 3, 0], [-1, 1, 3, 1], [3, 2, 0, -1], [0, 0, 3, 2]], A = shapes[rnd(shapes.length)], B = shapes[rnd(shapes.length)], C = [2, 4, 3, 0], jitter = [0, 1, 2, 3].map(function () { return rnd(3) - 1; });
  return [A, A, C, B].map(function (sh, r) {
    if (S.talk && kind === "verse") sh = sh.map(function (x) { return x * 0.3 - 1; });
    var strong = [], row = {}, before = null, i, p;
    for (i = 0; i <= steps / half; i++) { var c = chords[Math.min(3, Math.floor(i * half / per))], want = mid + sh[i % 4] * (kind === "chorus" ? 1.25 : 1) + jitter[i % 4] * (r === 3 ? 1.5 : 1), list = pcs(c).slice(0, 4); if (i >= steps / half - 1) { list = pcs(c).slice(0, 3); want = mid + (r === 3 ? -2 : r === 1 ? -1 : 2); } var n = near(list, want, before); n = clamp(n, o.mid - 9, o.mid + 11); strong.push(n); before = n; }
    for (p = -2; p < steps; p++) {
      var k = p < 0 ? 0 : Math.floor(p / half), a = strong[k], b = strong[Math.min(strong.length - 1, k + 1)], x = p < 0 ? 0 : (p % half) / half, ch = chords[Math.min(3, Math.max(0, Math.floor(p / per)))], own = pcs(ch);
      if (p < 0) { row[p] = near(scale, a - 2 - (p === -2 ? 1 : 0)); continue; } if (x === 0) { row[p] = a; continue; }
      // On the way from one strong note to the next: steps of the scale, now and then a note back.
      var way = a + (b - a) * x + (a === b ? [0, 2, 1, -1][Math.floor(x * 4) % 4] * (rnd(2) ? 1 : -1) : 0), sc = scale.filter(function (s) { return own.indexOf(s) >= 0 || !own.some(function (q) { return T.mod(q - s, 12) === 1 || T.mod(s - q, 12) === 1; }); }); row[p] = near(sc.length > 3 ? sc : scale, way);
    }
    return row;
  });
}
// ---- Who can sing, besides the built-in singers. kind neural: Chiaki (neural.js). sing and read: you (yourvoice.js).
// back: the built-in singer for the other voices in the chorus.
var MORE = [
  { id: "chiaki", name: "Chiaki, a woman with a real voice", kind: "neural", mid: 63, gender: 0, back: "woman" },
  { id: "chiakiyoung", name: "Chiaki, as a young man", kind: "neural", mid: 57, gender: -0.42, back: "man" },
  { id: "chiakideep", name: "Chiaki, as a man with a deep voice", kind: "neural", mid: 52, gender: -1, back: "man" },
  { id: "mesing", name: "Me: I sing it myself", kind: "sing" },
  { id: "meread", name: "Me: I read it, and the app makes me sing", kind: "read" }
];
function who_(id, mid) { if (SSV.BY[id]) return SSV.BY[id]; var x = MORE.filter(function (w) { return w.id === id; })[0]; if (!x || x.kind === "neural") return x || null; mid = mid >= 40 && mid <= 70 ? mid : 56; return { id: x.id, kind: x.kind, mid: mid, back: mid >= 57 ? "woman" : "man" }; }
// ---- The whole song. song: { title, parts }, M: { style, singer, key, tempo, seed, harmony, band }
function compose(song, M) {
  var S = styleOf(M), swings = Y.beatOf(S.beat[0]).swing > 0.2, rnd = SSL.dice((M.seed || 1) * 2654435761), who = who_(M.singer, M.mid), mid = who ? who.mid : 65, tempo = clamp(M.tempo || S.tempo, 50, 180), bars = S.meter === 3 ? 4 : 2, lineBeats = bars * S.meter;
  var key = M.key === undefined || M.key === null || M.key < 0 ? T.mod(mid - 4 + rnd(5) - (S.mode === "minor" ? 3 : 0), 12) : M.key, o = { style: S, key: key, mid: mid }, prog = {}, rows = {}, P = [], ev = [], voc = [], at = 0, lines = [];
  ["verse", "chorus", "bridge"].forEach(function (k) { prog[k] = T.roman(S[k][rnd(S[k].length)], key, lineBeats / 4); rows[k] = tuneRows(k, prog[k], o, rnd); }); prog.pre = T.roman(S.mode === "minor" ? "iv bVI bVII bVII" : "ii IV V V", key, lineBeats / 4); rows.pre = tuneRows("pre", prog.pre, o, rnd); prog.outro = prog.chorus; rows.outro = rows.chorus;
  var tonic = T.chord(key, S.mode === "minor" ? "min" : "maj", lineBeats / 2), five = T.roman(S.mode === "minor" ? "V" : "V", key, lineBeats / 4)[0];
  // An opening without singing: the chords of the verse.
  var intro = (tempo >= 100 && S.meter === 4) || S.meter === 3 ? 1 : 1; band("verse", prog.verse, at, 0, false, true); P.push({ name: "Opening", t: "intro", at: 0, beats: lineBeats * intro }); at += lineBeats * intro;
  var names = SSL.names(song.parts), first = at;
  song.parts.forEach(function (p, pi) {
    var kind = p.t, list = [], start = at; p.lines.forEach(function (l, li) { parts(l).forEach(function (x) { list.push({ text: x.text, sy: x.sy, li: li }); }); }); if (!list.length) return;
    var again = song.parts.slice(0, pi).filter(function (q) { return q.t === "chorus"; }).length;
    list.forEach(function (x, i) {
      var chords = prog[kind].map(function (c) { return JSON.parse(JSON.stringify(c)); }), end = i === list.length - 1, lastPart = pi === song.parts.length - 1, row = rows[kind][list.length === 2 ? i * 3 : list.length === 3 && i === 2 ? 3 : i % 4];
      var pl = place(x.sy, S.meter, i > 0 || pi > 0), notes = [];
      // The very last line comes home: the last word is sung on the home chord, with the strong 5 before it.
      if (end && lastPart) { var h = pl ? clamp(Math.floor(Math.max(0, pl.at[pl.at.length - 1]) / (pl.total / 4)), 0, 3) : 3; for (var z = h; z < 4; z++) chords[z] = T.chord(key, tonic.kind, lineBeats / 4); if (h > 0) { chords[h - 1] = JSON.parse(JSON.stringify(five)); chords[h - 1].beats = lineBeats / 4; } }
      band(kind, chords, at, pi, end && !lastPart, false, i === 0, again);
      if (pl) x.sy.forEach(function (s, k) {
        var a = pl.at[k], b = k + 1 < pl.at.length ? pl.at[k + 1] : null, isEnd = b === null, d = isEnd ? Math.min(4 + (a % 2 ? 1 : 0), pl.total - 1.4 - a) : b - a, c = chords[clamp(Math.floor(Math.max(0, a) / (pl.total / 4)), 0, 3)], n = row[a];
        if (d >= 3 || isEnd) n = near(pcs(c).slice(0, 3), n); if (isEnd && end && lastPart) n = near([key], o.mid - 1); d = Math.max(0.9, d); if (end && lastPart && isEnd) d = pl.total - a;
        notes.push({ t: at + a / 2, d: d / 2, n: n, on: s.on, v: s.v, co: s.co, chord: c, word: s.first ? s.text : "-" });
      });
      if (swings) notes.forEach(function (q) { if (Math.abs(q.t * 2 % 2) === 1) { q.t += 0.16; q.d = Math.max(0.35, q.d - 0.16); } }); swingGaps(notes);
      // The note before must end in time for this line.
      var prev = voc.length ? voc[voc.length - 1].notes : null; if (prev && notes.length) { prev = prev[prev.length - 1]; prev.d = Math.min(prev.d, Math.max(0.4, notes[0].t - prev.t - 0.1)); }
      if (notes.length) voc.push({ notes: notes, kind: kind, part: pi, text: x.text }); lines.push({ part: pi, line: x.li, at: at, text: x.text }); at += lineBeats;
    });
    P.push({ name: names[pi], t: kind, part: pi, at: start, beats: at - start });
  });
  // The end: one long chord.
  var endAt = at; P.push({ name: "Ending", t: "end", at: at, beats: S.meter * 2 }); var fin = T.voicing(tonic); fin.forEach(function (n, i) { ev.push({ t: at + i * 0.04, d: S.meter * 2, n: n, v: 0.95, p: "chord", inst: S.inst[1] }); }); ev.push({ t: at, d: S.meter * 2, n: T.bassOf(tonic), v: 0.95, p: "bass", inst: S.bass || "bass" }); if (S.beat[1] !== "none" && S.kit !== false) { ev.push({ t: at, d: 1, n: "crash", v: 0.7, p: "drum" }); ev.push({ t: at, d: 1, n: "kick", v: 0.9, p: "drum" }); } at += S.meter * 2;
  function swingGaps(ns) { for (var i = 0; i + 1 < ns.length; i++) if (ns[i].t + ns[i].d > ns[i + 1].t) ns[i].d = ns[i + 1].t - ns[i].t; }
  function band(kind, chords, at, pi, fill, isIntro, isFirst, again) {
    var big = kind === "chorus" || kind === "outro" ? 1 : 0, how = S.how[big], L = { chords: chords, style: how === "boom3" ? "held" : how, beat: S.beat[big], bass: !isIntro || S.beat[0] !== "none", inst: S.inst[big], meter: S.meter, tempo: tempo, low: S.low }, beats = lineBeats, bassBy = S.bass || "bass";
    // Distortion only sounds good with power chords, and low.
    var loud = L.inst === "dist"; if (loud) L.chords = chords.map(function (c) { return Object.assign({}, c, { kind: "5" }); });
    if (kind === "bridge" && S.more) { if (S.beat[0] !== "none") L.beat = S.beat[0]; } else if (kind === "bridge" && S.beat[1] !== "none") { L.beat = S.beat[1] === "country" || S.beat[1] === "swing" ? S.beat[1] : "ballad"; L.style = how === "boom3" ? "held" : "pulse"; } if (S.meter === 3 && L.beat !== "none" && Y.beatOf(L.beat).steps !== 12) L.beat = "waltz";
    var list = Y.events(L); if (how === "boom3") { list = list.filter(function (e) { return e.p !== "chord"; }); var before = null, x = 0; chords.forEach(function (c) { var v = T.voicing(c, before); before = v; for (var b = 0; b < c.beats; b++) if (b % 3) v.forEach(function (n) { list.push({ t: x + b, d: 0.6, n: n, v: 0.7, p: "chord" }); }); x += c.beats; }); }
    list.forEach(function (e) {
      if (e.p === "drum" && fill && S.kit !== false && e.t >= beats - (S.meter === 3 ? 1.5 : 2)) return;
      ev.push({ t: at + e.t, d: e.d, n: loud && e.p === "chord" ? e.n - 12 : e.n, v: e.v * (isIntro ? 0.95 : big ? 1 : 0.86), p: e.p, inst: e.p === "drum" ? "drum" : e.p === "bass" ? bassBy : L.inst });
    });
    if (S.pad && (big || kind === "bridge") && !isIntro) { var b0 = null, y = 0; chords.forEach(function (c) { var v = T.voicing(c, b0); b0 = v; v.slice(0, 3).forEach(function (n) { ev.push({ t: at + y, d: c.beats, n: n + (S.pad === "organ" ? 0 : 12), v: S.pad === "organ" ? 0.4 : 0.5, p: "pad", inst: S.pad }); }); y += c.beats; }); }
    if (fill && S.beat[1] !== "none" && S.kit !== false) { var f0 = beats - (S.meter === 3 ? 1.5 : 2), row = S.meter === 3 ? ["snare", "snare", "tom"] : ["snare", "snare", "tom", "tom"]; row.forEach(function (d, i) { ev.push({ t: at + f0 + i * 0.5, d: 0.2, n: d, v: 0.6 + i * 0.1, p: "drum", inst: "drum" }); }); ev.push({ t: at + f0, d: 0.2, n: "kick", v: 0.7, p: "drum", inst: "drum" }); }
    if (isFirst && big && S.beat[1] !== "none" && S.kit !== false) ev.push({ t: at, d: 1, n: "crash", v: 0.55, p: "drum", inst: "drum" });
  }
  if (S.lead) solo();
  // One player opens the song with the tune of the verse, and answers in the gaps between the lines.
  function solo() {
    var up = mid < 56 ? 12 : 0, put = function (t, d, n, v) { ev.push({ t: t, d: d, n: n + up, v: v, p: "lead", inst: S.lead }); }, spots = S.meter === 3 ? [0, 4, 6, 10, 12, 16, 18] : [0, 2, 3, 4, 6, 8, 10, 11, 12], r = rows.verse[0];
    spots.forEach(function (p, i) { put(p / 2, ((spots[i + 1] || p + 3) - p) / 2 * 0.95, r[p], 1.15); });
    voc.forEach(function (x, i) { var z = x.notes[x.notes.length - 1], from = Math.ceil((z.t + z.d) * 2) / 2, next = voc[i + 1], to = next ? next.notes[0].t : from; if (to - from < 1 || i % 2 === 0 && x.kind === "verse") return; var c = z.chord, n = near(pcs(c).slice(0, 3), z.n + 4), k = Math.min(4, Math.floor((to - from) * 2)); for (var j = 0; j < k; j++) put(from + j / 2, 0.46, near(j % 2 ? (S.scale || T.MODES[S.mode].s).map(function (q) { return T.mod(q + key, 12); }) : pcs(c).slice(0, 3), n - j * 1.7), 0.9); });
  }
  ev.sort(function (a, b) { return a.t - b.t; });
  return { title: song.title, style: S.id, genre: M.genre || "", singer: M.singer, mid: mid, harmony: !!M.harmony && !!who, tempo: tempo, meter: S.meter, key: key, mode: S.mode, beats: at, secs: at * 60 / tempo + 2, sung: first, parts: P, lines: lines, ev: ev, voc: voc, mix: { band: M.band === undefined ? 80 : M.band }, seed: M.seed || 1, endAt: endAt };
}
// A second voice: the next note of the chord above or below the tune.
function second(n, c, up) { var list = pcs(c).slice(0, 3); for (var i = 3; i < 10; i++) if (list.indexOf(T.mod(n + (up ? i : -i), 12)) >= 0) return n + (up ? i : -i); return n + (up ? 4 : -4); }
// ---- Playing it all into one sound, in small steps, so the window never stands still.
// P.lead: the lines that Chiaki sang, or that you read, one for every line of P.voc; P.take: your own singing. SST.voices makes them.
// Call step() until it gives back true; done() says how far it is, from 0 to 1, and sound holds the result.
function job(P) {
  var q = 60 / P.tempo, n = Math.ceil(P.secs * RATE), l = new Float32Array(n), r = new Float32Array(n), v = null, wide = null, steps = [], i, J = { n: 0, sound: null }, who = who_(P.singer, P.mid), made = who && (who.back || who.id), guide = P.guide || "", soft = who && who.kind ? 0.6 : 1, bandLoud = (P.mix.band === undefined ? 80 : P.mix.band) / 80 * (who ? 0.52 : 0.85);
  for (i = 0; i < P.ev.length; i += 60) (function (from) { steps.push(function () {
    for (var k = from; k < Math.min(P.ev.length, from + 60); k++) { var e = P.ev[k], at = Math.round(e.t * q * RATE); if (at >= n) continue;
      if (e.p === "drum") { var b = Y.tone("drum", e.n, 0); Y.lay(l, r, b, at, b.length, 1, e.v * 0.55 * bandLoud, Y.PAN[e.n], false); continue; }
      var tail = Math.round((Y.TAIL[e.inst] || 0.12) * RATE), hold = Math.round(e.d * q * RATE); Y.lay(l, r, Y.tone(e.inst, e.n, (hold + tail) / RATE), at, hold, tail, e.v * Y.LEVEL[e.inst] * (e.p === "bass" && !/bass|upright|sub/.test(e.inst) ? 2 : 1) * bandLoud, e.p === "bass" ? 0 : e.p === "lead" ? 0.22 : e.p === "pad" ? (e.n % 2 ? 0.3 : -0.3) : clamp((e.n - 62) / 50, -0.35, 0.35), false); }
  }); })(i);
  // How much louder a real voice must be, to be as loud as the built-in singers.
  function even(b) { var l = []; for (var i = 0; i + 960 < b.length; i += 960) { var s = 0; for (var j = 0; j < 960; j += 4) s += b[i + j] * b[i + j]; s = Math.sqrt(s / 240); if (s > 0.02) l.push(s); } l.sort(function (a, b) { return a - b; }); return l.length ? clamp(0.21 / l[l.length >> 1], 0.6, 2) : 1; }
  function mixIn(to, s, gain) { var at = Math.round(s.at * RATE), b = s.b; for (var k = Math.max(0, -at); k < b.length && at + k < n; k++) to[at + k] += b[k] * gain; }
  if (who && !guide) {
    // The band steps back while somebody sings, and comes forward again in between.
    steps.push(function () {
      v = new Float32Array(n); wide = new Float32Array(n); var g = 1, k = 0, slow = 1 - Math.exp(-1 / (0.12 * RATE)), list = P.voc.map(function (x) { var z = x.notes[x.notes.length - 1]; return [(x.notes[0].t * q - 0.25) * RATE, (z.t + z.d) * q * RATE]; }), low = { bells: 0.42 }[styleOf(P).inst[0]] || 0.6;
      for (var i = 0; i < n; i++) { while (k < list.length && i > list[k][1]) k++; g += ((k < list.length && i >= list[k][0] ? low : 1) - g) * slow; l[i] *= g; r[i] *= g; }
    });
    P.voc.forEach(function (x, k) {
      var sec = function (f, late) { return x.notes.map(function (z) { return { t: z.t * q + (late || 0), d: z.d * q, n: f ? f(z) : z.n, on: z.on, v: z.v, co: z.co }; }); };
      if (P.take === undefined) steps.push(function () { var s = P.lead && P.lead[k]; if (s) mixIn(v, s, 0.62 * even(s.b)); else mixIn(v, SSV.sing(sec(), made, P.seed + k), 0.62); });
      if (P.harmony && (x.kind === "chorus" || x.kind === "outro")) { steps.push(function () { mixIn(wide, SSV.sing(sec(function (z) { return second(z.n, z.chord, true); }, 0.012), made, P.seed + k + 500), 0.17 * soft); }); steps.push(function () { mixIn(wide, SSV.sing(sec(function (z) { return second(z.n, z.chord, false); }, 0.021), made === "woman" || made === "highwoman" ? "soft" : made, P.seed + k + 900), 0.15 * soft); }); }
    });
    if (P.take) steps.push(function () { mixIn(v, P.take, 0.64 * even(P.take.b)); });
  } else if (guide === "voice") P.voc.forEach(function (x, k) { steps.push(function () { var s = SSV.sing(x.notes.map(function (z) { return { t: z.t * q, d: z.d * q, n: z.n, on: z.on, v: z.v, co: z.co }; }), made, P.seed + k); mixIn(l, s, 0.3); mixIn(r, s, 0.3); }); });
  else if (P.singer === "flute" || guide === "flute") P.voc.forEach(function (x) { steps.push(function () { x.notes.forEach(function (z) { var hold = Math.round(z.d * q * RATE * 0.93), tail = Math.round(0.07 * RATE); Y.lay(l, r, Y.tone("flute", z.n + 12, (hold + tail) / RATE), Math.round(z.t * q * RATE), hold, tail, 0.2, 0, false); }); }); });
  // A room around the singer.
  if (who && !guide) {
    var combs = [[1687, 1601, 2053, 2251], [1747, 1559, 1999, 2311]].map(function (c) { return c.map(function (d) { return { b: new Float32Array(d), p: 0, s: 0 }; }); }), all = [[605, 480], [631, 453]].map(function (c) { return c.map(function (d) { return { b: new Float32Array(d), p: 0 }; }); }), part = RATE * 8, wet = { lullaby: 0.2, ballad: 0.2, sad: 0.22, gospel: 0.2 }[P.style] || 0.14; if (styleOf(P).wet) wet = styleOf(P).wet;
    for (i = 0; i < n; i += part) (function (from) { steps.push(function () {
      var to = Math.min(n, from + part), out = [l, r];
      for (var k = from; k < to; k++) { var dry = v[k], w = wide[k], inp = (dry + w) * 0.25; for (var c = 0; c < 2; c++) { var s = 0, cs = combs[c]; for (var j = 0; j < 4; j++) { var x = cs[j], o = x.b[x.p]; s += o; x.s += (o - x.s) * 0.6; x.b[x.p] = inp + x.s * 0.8; if (++x.p >= x.b.length) x.p = 0; } for (j = 0; j < 2; j++) { var a = all[c][j], y = a.b[a.p]; a.b[a.p] = s + y * 0.5; s = y - s * 0.5; if (++a.p >= a.b.length) a.p = 0; } out[c][k] += dry + s * wet + (c ? w : wide[k > 700 ? k - 700 : 0] ) * 0.9; } }
    }); })(i);
  }
  steps.push(function () {
    v = wide = null; var top = 0, k, fade = Math.round(1.5 * RATE); for (k = 0; k < fade; k++) { l[n - 1 - k] *= k / fade; r[n - 1 - k] *= k / fade; }
    for (k = 0; k < n; k++) { var x = Math.abs(l[k]), y = Math.abs(r[k]); if (x > top) top = x; if (y > top) top = y; } var g = top > 0.001 ? Math.min(3, 1.15 / top) : 1; for (k = 0; k < n; k++) { l[k] *= g; r[k] *= g; } Y.soften(l, r); J.sound = { l: l, r: r };
  });
  J.step = function () { if (J.n < steps.length) steps[J.n++](); return J.n >= steps.length; }; J.done = function () { return J.n / steps.length; }; J.steps = steps.length; return J;
}
// The voices that need time or a model, before job(P). env: run (the models), take(id) and rest() give promises,
// going() is false when it must stop, progress(part), cache (an object that keeps the lines Chiaki sang).
function voices(P, env) {
  var who = who_(P.singer, P.mid), q = 60 / P.tempo, i = 0, sung = []; if (!who || !who.kind || P.guide) return Promise.resolve(true);
  var secs = function (x) { return x.notes.map(function (z) { return { t: z.t * q, d: z.d * q, n: z.n, on: z.on, v: z.v, co: z.co }; }); };
  if (who.kind === "sing") return env.take(P.rec.id).then(function (x) { if (!x) throw new Error("no recording"); return SSY.sung(x, P.voc.map(secs), P.rec, env); }).then(function (t) { P.take = t; return true; });
  var takes = {}, next = function () {
    if (!env.going()) return Promise.resolve(false); if (i >= P.voc.length) { P.lead = sung; return Promise.resolve(true); } env.progress(i / P.voc.length); var x = P.voc[i], notes = secs(x), p, t0 = notes[0].t;
    if (who.kind === "neural") {
      // A line that comes back with the same notes is sung once.
      var rel = notes.map(function (z) { return Object.assign({}, z, { t: +(z.t - t0).toFixed(4), d: +z.d.toFixed(4) }); }), id = JSON.stringify([who.id, rel]); if (!env.cache) env.cache = {};
      p = env.cache[id] ? Promise.resolve(env.cache[id]) : SSN.sing(env.run, rel, { gender: who.gender }).then(function (s) { SSV.even(s.b); var keys = Object.keys(env.cache); if (keys.length > 60) delete env.cache[keys[0]]; env.cache[id] = { at: s.at, b: s.b }; return s; });
      p = p.then(function (s) { return { at: s.at + t0, b: s.b }; });
    } else {
      var rid = P.reads && P.reads[x.text]; p = !rid ? Promise.resolve(null) : (takes[rid] ? Promise.resolve(takes[rid]) : env.take(rid).then(function (y) { return y && (takes[rid] = { x: y = SSY.clean(y), found: SSY.find(y, notes) }); })).then(function (t) { return t && t.found ? SSY.sing(t.x, t.found, notes, env.run) : null; });
    }
    return p.then(function (s) { sung.push(s); i++; return env.rest(); }).then(next);
  };
  return next();
}
function render(P) { var j = job(P); while (!j.step()) { /* on */ } return j.sound; }
function secOf(P, beat) { return beat * 60 / P.tempo; }
// Which part and which line are heard at this moment.
function partAt(P, sec) { var b = sec * P.tempo / 60 + 0.02, i = 0; for (var k = 0; k < P.parts.length; k++) if (P.parts[k].at <= b) i = k; return i; }
function lineAt(P, sec) { var b = sec * P.tempo / 60 + 1, x = null; if (b >= P.endAt + 1) return null; P.lines.forEach(function (l) { if (l.at <= b) x = l; }); return x; }
function midi(P) {
  var S = styleOf(P), pick = function (p) { return P.ev.filter(function (e) { return e.p === p; }); }, tune = []; P.voc.forEach(function (x) { x.notes.forEach(function (z) { tune.push({ t: z.t, d: z.d, n: z.n, v: 0.85, word: z.word }); }); });
  return Y.midi({ name: P.title, tempo: P.tempo, meter: P.meter }, [["Voice", 0, 53, tune], ["Chords", 1, Y.PROGRAM[S.inst[1]], pick("chord")], ["Bass", 2, Y.PROGRAM[S.bass || "bass"], pick("bass")], ["Backing", 3, Y.PROGRAM[S.pad || "strings"], pick("pad")], ["Lead", 4, Y.PROGRAM[S.lead || "flute"], pick("lead")], ["Drums", 9, 0, pick("drum")]]);
}
return { STYLES: STYLES, BY: BY, styleOf: styleOf, NOBODY: NOBODY, MORE: MORE, who: who_, voices: voices, compose: compose, place: place, parts: parts, job: job, render: render, secOf: secOf, partAt: partAt, lineAt: lineAt, midi: midi };
})();
if (typeof module !== "undefined") module.exports = SST;
