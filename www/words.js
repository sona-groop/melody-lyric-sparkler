// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler: how words sound. Looks words up in the dictionary (dict.js), guesses the ones that are not
// there, parts them into syllables, and finds rhymes. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SSW = (function () {
"use strict";
var V = "AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW".split(" "), C = "B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH".split(" ");
var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&()*";
function decode(code) { return code.split("").map(function (c) { var i = A.indexOf(c); return i < 45 ? { p: V[Math.floor(i / 3)], s: i % 3 } : { p: C[i - 45], s: -1 }; }); }
// The dictionary is one long text with the words in order, so a word is found by halving.
function find(w) {
  var lo = 0, hi = SSD.length - 1;
  while (lo < hi) {
    var mid = (lo + hi) >> 1, a = SSD.lastIndexOf("\n", mid), b = SSD.indexOf("\n", a + 1); if (b < 0) return null;
    var e = a + 1; while (!/[ !:]/.test(SSD[e])) e++;
    var x = SSD.slice(a + 1, e); if (x === w) return { code: SSD.slice(e + 1, b), common: SSD[e] !== " " };
    if (x < w) lo = b; else hi = a;
  }
  return null;
}
var P = function (s) { return s.split(" ").filter(Boolean).map(function (x) { var d = /\d$/.test(x); return { p: d ? x.slice(0, -1) : x, s: d ? parseInt(x.slice(-1), 10) : -1 }; }); };
// ---- Words that are not in the dictionary: letters to sounds. The longest fitting letters win.
var RULES = [
  [/^tion/, "SH AH0 N"], [/^sion/, "ZH AH0 N"], [/^ture/, "CH ER0"], [/^ough/, "AO1"], [/^augh/, "AO1"], [/^eigh/, "EY1"], [/^igh/, "AY1"], [/^tch/, "CH"], [/^sch/, "S K"], [/^dge/, "JH"], [/^ck/, "K"], [/^ch/, "CH"], [/^sh/, "SH"], [/^th/, "TH"], [/^ph/, "F"], [/^wh/, "W"], [/^qu/, "K W"], [/^ng$/, "NG"], [/^nk/, "NG K"], [/^gh/, "G"], [/^kn/, "N"], [/^wr/, "R"],
  [/^air/, "EH1 R"], [/^are$/, "EH1 R"], [/^ear/, "IH1 R"], [/^eer/, "IH1 R"], [/^ire$/, "AY1 ER0"], [/^oar/, "AO1 R"], [/^oor/, "AO1 R"], [/^ore$/, "AO1 R"], [/^our/, "AW1 ER0"], [/^ure$/, "UH1 R"], [/^ar/, "AA1 R"], [/^or/, "AO1 R"], [/^er/, "ER1"], [/^ir/, "ER1"], [/^ur/, "ER1"], [/^all/, "AO1 L"], [/^le$/, "AH0 L"],
  [/^ai/, "EY1"], [/^ay/, "EY1"], [/^au/, "AO1"], [/^aw/, "AO1"], [/^ee/, "IY1"], [/^ea/, "IY1"], [/^ei/, "IY1"], [/^ey$/, "IY0"], [/^ew/, "UW1"], [/^eu/, "UW1"], [/^ie$/, "IY0"], [/^ie/, "IY1"], [/^oa/, "OW1"], [/^oe$/, "OW1"], [/^oi/, "OY1"], [/^oy/, "OY1"], [/^oo/, "UW1"], [/^ou/, "AW1"], [/^ow$/, "OW1"], [/^ow/, "AW1"], [/^ue$/, "UW1"], [/^ui/, "UW1"], [/^ia$/, "IY0 AH0"], [/^io$/, "IY0 OW0"],
  [/^a[^aeiouywx]e$/, "EY1", 1], [/^e[^aeiouywx]e$/, "IY1", 1], [/^i[^aeiouywx]e$/, "AY1", 1], [/^y[^aeiouywx]e$/, "AY1", 1], [/^o[^aeiouywx]e$/, "OW1", 1], [/^u[^aeiouywx]e$/, "UW1", 1],
  [/^a$/, "AH0"], [/^i$/, "IY0"], [/^o$/, "OW0"], [/^u$/, "UW1"], [/^a[^aeiouy][aeiouy]/, "EY1", 1], [/^i[^aeiouy][aeiouy]/, "IY1", 1], [/^o[^aeiouy][aeiouy]/, "OW1", 1], [/^u[^aeiouy][aeiouy]/, "UW1", 1],
  [/^bb/, "B"], [/^cc/, "K"], [/^dd/, "D"], [/^ff/, "F"], [/^gg/, "G"], [/^ll/, "L"], [/^mm/, "M"], [/^nn/, "N"], [/^pp/, "P"], [/^rr/, "R"], [/^ss/, "S"], [/^tt/, "T"], [/^zz/, "Z"], [/^c(?=[eiy])/, "S"], [/^g(?=[eiy])/, "JH"],
  [/^a/, "AE1"], [/^b/, "B"], [/^c/, "K"], [/^d/, "D"], [/^e/, "EH1"], [/^f/, "F"], [/^g/, "G"], [/^h/, "HH"], [/^i/, "IH1"], [/^j/, "JH"], [/^k/, "K"], [/^l/, "L"], [/^m/, "M"], [/^n/, "N"], [/^o/, "AA1"], [/^p/, "P"], [/^q/, "K"], [/^r/, "R"], [/^s/, "S"], [/^t/, "T"], [/^u/, "AH1"], [/^v/, "V"], [/^w/, "W"], [/^x/, "K S"], [/^z/, "Z"]
];
function letters(w) {
  var out = [], i = 0;
  while (i < w.length) {
    var rest = w.slice(i), c = w[i];
    if (c === "y") { var end = i === w.length - 1; out = out.concat(i === 0 ? P("Y") : P(end ? (out.some(function (x) { return x.s >= 0; }) ? "IY0" : "AY1") : "IH1")); i++; continue; }
    if (c === "e" && i === w.length - 1 && out.some(function (x) { return x.s >= 0; })) break;
    var hit = null; for (var k = 0; k < RULES.length; k++) { var m = RULES[k][0].exec(rest); if (m) { hit = RULES[k]; i += hit[2] || m[0].length; break; } }
    if (hit) out = out.concat(P(hit[1])); else i++;
  }
  // Only one strong syllable: in long words the one before the last.
  var vs = out.filter(function (x) { return x.s >= 0; }); if (!vs.length) { out = P("AH1").concat(out); vs = [out[0]]; }
  var strong = vs.filter(function (x) { return x.s === 1; }), keep = strong[strong.length > 1 && strong[strong.length - 1] === vs[vs.length - 1] ? strong.length - 2 : strong.length - 1] || vs[0];
  vs.forEach(function (x) { x.s = x === keep ? 1 : 0; }); return out;
}
// Words that are said another way in songs than the dictionary has them first, or that have two ways.
var SUNG = { tears: "T IH1 R Z", tear: "T IH1 R", live: "L IH1 V", close: "K L OW1 Z", lead: "L IY1 D", wind: "W IH1 N D", our: "AA1 R", every: "EH1 V R IY0", everything: "EH1 V R IY0 TH IH2 NG", everyone: "EH1 V R IY0 W AH2 N", everybody: "EH1 V R IY0 B AA2 D IY0", a: "AH0", the: "DH AH0", and: "AE1 N D", to: "T UW1", for: "F AO1 R", or: "AO1 R", of: "AH1 V", "'cause": "K AH1 Z", cause: "K AO1 Z", chocolate: "CH AA1 K L AH0 T", favorite: "F EY1 V R IH0 T", sona: "S OW1 N AH0", ooh: "UW1", oh: "OW1", ah: "AA1", mmm: "M AH1 M", hallelujah: "HH AE2 L AH0 L UW1 Y AH0", yeah: "Y AE1", la: "L AA1", na: "N AA1", whoa: "W OW1", because: "B IH0 K AH1 Z", was: "W AH1 Z", what: "W AH1 T", can: "K AE1 N", "i'm": "AY1 M", till: "T IH1 L" };
var voiceless = { P: 1, T: 1, K: 1, F: 1, TH: 1 }, hiss = { S: 1, Z: 1, SH: 1, ZH: 1, CH: 1, JH: 1 }, cache = {}, n = 0;
function phones(word) {
  var w = String(word).toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z']/g, ""); if (!w.replace(/'/g, "")) return [];
  if (cache["$" + w]) return cache["$" + w]; if (++n > 5000) { cache = {}; n = 0; }
  return (cache["$" + w] = guess(w));
}
function guess(w) {
  if (Object.prototype.hasOwnProperty.call(SUNG, w)) return P(SUNG[w]);
  var f = find(w); if (f) return decode(f.code);
  var bare = w.replace(/^'+|'+$/g, "").replace(/'/g, ""), base, a, last;
  if (/in'$/.test(w) && (f = find(w.slice(0, -1) + "g"))) { a = decode(f.code); a[a.length - 1] = { p: "N", s: -1 }; return a; }
  if ((f = find(bare))) return decode(f.code);
  if (/s$/.test(bare) && bare.length > 3 && (f = find(bare.slice(0, -1)))) { a = decode(f.code); last = a[a.length - 1].p; return a.concat(hiss[last] ? P("IH0 Z") : voiceless[last] ? P("S") : P("Z")); }
  if (/ed$/.test(bare) && ((f = find(bare.slice(0, -2))) || (f = find(bare.slice(0, -1))))) { a = decode(f.code); last = a[a.length - 1].p; return a.concat(last === "T" || last === "D" ? P("IH0 D") : voiceless[last] || (hiss[last] && last !== "Z" && last !== "JH") ? P("T") : P("D")); }
  if (/ing$/.test(bare) && ((f = find(bare.slice(0, -3))) || (f = find(bare.slice(0, -3) + "e")))) return decode(f.code).concat(P("IH0 NG"));
  if (/ly$/.test(bare) && (f = find(bare.slice(0, -2)))) return decode(f.code).concat(P("L IY0"));
  for (var i = bare.length - 3; i >= 3; i--) { a = find(bare.slice(0, i)); base = find(bare.slice(i)); if (a && base && a.common && base.common) return decode(a.code).concat(decode(base.code).map(function (x) { return { p: x.p, s: x.s === 1 ? 2 : x.s }; })); }
  return letters(bare);
}
// ---- Numbers are read as words.
var ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), TENS = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function number(k) {
  if (k < 20) return ONES[k]; if (k < 100) return TENS[Math.floor(k / 10)] + (k % 10 ? " " + ONES[k % 10] : "");
  if (k >= 1100 && k < 2000 || k >= 2010 && k < 2100) return number(Math.floor(k / 100)) + " " + (k % 100 ? (k % 100 < 10 ? "oh " : "") + number(k % 100) : "hundred");
  if (k < 1000) return ONES[Math.floor(k / 100)] + " hundred" + (k % 100 ? " " + number(k % 100) : ""); if (k < 1e6) return number(Math.floor(k / 1000)) + " thousand" + (k % 1000 ? " " + number(k % 1000) : "");
  return String(k).split("").map(function (d) { return ONES[d]; }).join(" ");
}
function split(text) { return String(text).replace(/[’‘`]/g, "'").replace(/&/g, " and ").replace(/\d+/g, function (d) { return " " + (d.length > 6 ? d.split("").map(function (x) { return ONES[x]; }).join(" ") : number(parseInt(d, 10))) + " "; }).replace(/[^A-Za-zÀ-ÿ']+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(" ").filter(function (w) { return /[A-Za-z]/.test(w); }); }
// ---- Syllables. As many sounds as English allows go in front of the next vowel.
var ONSET = {}; "B CH D DH F G HH JH K L M N P R S SH T TH V W Y Z ZH|P L|P R|P Y|B L|B R|B Y|T R|T W|D R|D W|K L|K R|K W|K Y|G L|G R|G W|F L|F R|F Y|V Y|M Y|HH Y|TH R|SH R|S P|S T|S K|S M|S N|S L|S W|S F|S P L|S P R|S T R|S K R|S K W|S P Y|S K Y".split("|").forEach(function (g, i) { if (i) ONSET[g] = 1; else g.split(" ").forEach(function (x) { ONSET[x] = 1; }); });
function syllables(word) {
  var ph = phones(word), out = [], pre = [];
  ph.forEach(function (x) {
    if (x.s < 0) { pre.push(x.p); return; }
    var on = pre; if (out.length) { var k = 0; while (k < pre.length && !ONSET[pre.slice(k).join(" ")]) k++; out[out.length - 1].co = pre.slice(0, k); on = pre.slice(k); }
    out.push({ on: on, v: x.p, co: [], s: x.s }); pre = [];
  });
  if (out.length) out[out.length - 1].co = pre; return out;
}
// Small words that are sung lightly.
var LIGHT = {}; "a an the and of to in on at for from with as is was are were be been am or but so if my your his her its our their i you he she it we they me him them us that this than then when while by just will would can could do does did has have had i'm i'll i've i'd you're you'll it's we're we'll they're there's where who what into upon oh".split(" ").forEach(function (w) { LIGHT[w] = 1; });
// Every syllable of a line, with how strong it is: 0 light, 1 middle, 2 strong.
function line(text) {
  var out = []; split(text).forEach(function (w, wi) { var l = LIGHT[w.toLowerCase()], sy = syllables(w); sy.forEach(function (s, i) { out.push({ on: s.on, v: s.v, co: s.co, word: wi, first: i === 0, last: i === sy.length - 1, text: w, w: sy.length === 1 ? (l ? 0.3 : 1.6) : s.s === 1 ? (l ? 1.2 : 2) : s.s === 2 ? 1 : 0 }); }); }); return out;
}
function count(text) { return line(text).length; }
// ---- Rhymes: the same sounds from the last strong vowel to the end.
function tail(word) { var ph = phones(word), i = ph.length - 1; while (i >= 0 && !(ph[i].s > 0)) i--; if (i < 0) { i = ph.length - 1; while (i > 0 && ph[i].s < 0) i--; } return ph.slice(Math.max(0, i)); }
function key(word) { return tail(word).map(function (x) { return x.p; }).join(" ").replace(/^IH R/, "IY R").replace(/^UH R/, "AO R"); }
function lastWord(text) { var w = split(text); return w.length ? w[w.length - 1].toLowerCase() : ""; }
function rhyme(a, b) { return key(lastWord(a)) === key(lastWord(b)) && !!lastWord(a); }
function enc(x, s) { var i = V.indexOf(x.p); return i >= 0 ? A[i * 3 + (s === undefined ? x.s : s)] : A[45 + C.indexOf(x.p)]; }
// Words that rhyme, the common ones first.
function rhymes(word, most) {
  var t = tail(word), out = [], rare = [], me = phones(word).map(function (x) { return x.p; }).join(" "), seen = {}; if (!t.length || t[0].s < 0) return [];
  [1, 2].forEach(function (s) {
    var want = enc(t[0], s) + t.slice(1).map(function (x) { return enc(x); }).join("") + "\n", at = -1;
    while ((at = SSD.indexOf(want, at + 1)) >= 0) { var a = SSD.lastIndexOf("\n", at - 1), row = SSD.slice(a + 1, at), m = /^([a-z']+)([ !:])/.exec(row); if (!m || m[1] === word.toLowerCase() || /^'|''/.test(m[1])) continue; var ph = phones(m[1]).map(function (x) { return x.p; }).join(" "); if (ph === me || seen[m[1]]) continue; seen[m[1]] = m[2] === ":" ? 1 : 2; if (m[2] !== " ") out.push(m[1]); else if (rare.length < 40 && m[1].indexOf("'") < 0) rare.push(m[1]); }
  });
  out.sort(function (a, b) { return seen[a] - seen[b] || a.length - b.length || (a < b ? -1 : 1); }); return (out.length >= 4 ? out : out.concat(rare)).slice(0, most || 40);
}
return { find: find, phones: phones, syllables: syllables, line: line, count: count, split: split, key: key, rhyme: rhyme, rhymes: rhymes, lastWord: lastWord };
})();
if (typeof module !== "undefined") module.exports = SSW;
