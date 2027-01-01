// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Sparkler: keeps finished songs, and knows who signs in. The sound of a finished song is packed as FLAC,
// without any loss at 16 bits, a little at a time. A password is kept only as a hash.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var STR = (function () {
"use strict";
var BLOCK = 4096, PARTS = 4, RATE = 48000;   // a block has 2 to the power PARTS pieces, each with its own Rice number
var CRC8 = [], CRC16 = [];
for (var i = 0; i < 256; i++) { var a = i, b = i << 8; for (var j = 0; j < 8; j++) { a = a & 128 ? (a << 1 ^ 7) & 255 : a << 1; b = b & 32768 ? (b << 1 ^ 0x8005) & 65535 : b << 1; } CRC8.push(a); CRC16.push(b); }
function crc8(d, from, to) { var c = 0; for (; from < to; from++) c = CRC8[c ^ d[from]]; return c; }
function crc16(d, from, to) { var c = 0; for (; from < to; from++) c = (c << 8 & 65535) ^ CRC16[c >> 8 ^ d[from]]; return c; }
// ---- Writing bits
function Bits() { this.d = new Uint8Array(1 << 20); this.n = 0; this.v = 0; this.k = 0; }
Bits.prototype.put = function (v, n) {   // at most 24 bits at once
  this.v = this.v << n | v; this.k += n;
  while (this.k >= 8) { this.k -= 8; this.d[this.n++] = this.v >>> this.k & 255; } this.v &= (1 << this.k) - 1;
};
Bits.prototype.room = function (n) { if (this.n + n > this.d.length) { var d = new Uint8Array(Math.max(this.d.length * 2, this.n + n)); d.set(this.d.subarray(0, this.n)); this.d = d; } };
Bits.prototype.even = function () { if (this.k) this.put(0, 8 - this.k); };
Bits.prototype.rice = function (u, k) { var q = Math.floor(u / Math.pow(2, k)); while (q > 23) { this.put(0, 24); q -= 24; } this.put(1, q + 1); if (k) this.put(u & (1 << k) - 1, k); };
// ---- One channel of one block: the best of five simple guesses, and what is left after it
var left = [0, 1, 2, 3, 4].map(function () { return new Int32Array(BLOCK); });
function channel(w, x, n, bits) {
  var same = true, i, o, best = 0, sum = [0, 0, 0, 0, 0]; for (i = 1; i < n; i++) if (x[i] !== x[0]) { same = false; break; }
  if (same) { w.put(0, 8); w.put(x[0] & (1 << bits) - 1, bits); return; }
  var top = n > 4 && n % (1 << PARTS) === 0 ? 4 : 0; left[0].set(x.subarray(0, n));
  for (o = 1; o <= top; o++) { var a = left[o - 1], b = left[o]; for (i = o; i < n; i++) b[i] = a[i] - a[i - 1]; }
  for (o = 0; o <= top; o++) { var l = left[o], s = 0; for (i = top; i < n; i++) s += l[i] < 0 ? -l[i] : l[i]; sum[o] = s; if (s < sum[best]) best = o; }
  w.put(8 + best << 1, 8); for (i = 0; i < best; i++) w.put(x[i] & (1 << bits) - 1, bits);
  var P = n % (1 << PARTS) === 0 && n >> PARTS > 4 ? PARTS : 0, len = n >> P, r = left[best]; w.put(1, 2); w.put(P, 4);
  for (var p = 0; p < 1 << P; p++) {
    var from = p ? p * len : best, to = (p + 1) * len, t = 0, k = 0; for (i = from; i < to; i++) t += r[i] < 0 ? -2 * r[i] - 1 : 2 * r[i];
    var m = t / Math.max(1, to - from); while (k < 22 && m > 1.4 * Math.pow(2, k)) k++; w.put(k, 5);
    for (i = from; i < to; i++) w.rice(r[i] < 0 ? -2 * r[i] - 1 : 2 * r[i], k);
  }
}
// The number of the block, written like a letter in UTF-8.
function number(w, n) { if (n < 128) w.put(n, 8); else if (n < 2048) { w.put(192 | n >> 6, 8); w.put(128 | n & 63, 8); } else if (n < 65536) { w.put(224 | n >> 12, 8); w.put(128 | n >> 6 & 63, 8); w.put(128 | n & 63, 8); } else { w.put(240 | n >> 18, 8); w.put(128 | n >> 12 & 63, 8); w.put(128 | n >> 6 & 63, 8); w.put(128 | n & 63, 8); } }
// Packs a sound {l, r}. Call step() until it gives true; then bytes is the file.
function pack(sound) {
  var N = sound.l.length, w = new Bits(), at = 0, f = 0, L = new Int32Array(BLOCK), R = new Int32Array(BLOCK), M = new Int32Array(BLOCK), S = new Int32Array(BLOCK);
  [0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, 34].forEach(function (x) { w.put(x, 8); }); w.put(BLOCK, 16); w.put(BLOCK, 16); w.put(0, 24); w.put(0, 24);
  w.put(RATE, 20); w.put(1, 3); w.put(15, 5); w.put(0, 4); w.put(N >>> 16, 16); w.put(N & 65535, 16); for (var i = 0; i < 16; i++) w.put(0, 8);
  var P = { bytes: null, done: function () { return N ? at / N : 1; }, step: function () {
    if (at >= N) { P.bytes = w.d.slice(0, w.n); return true; } var n = Math.min(BLOCK, N - at), from, i, a = 0, b = 0, c = 0, d = 0, l = sound.l, r = sound.r; w.room(n * 12 + 64); from = w.n;
    for (i = 0; i < n; i++) { var x = Math.round(l[at + i] * 32767) || 0, y = Math.round(r[at + i] * 32767) || 0; x = x > 32767 ? 32767 : x < -32768 ? -32768 : x; y = y > 32767 ? 32767 : y < -32768 ? -32768 : y; L[i] = x; R[i] = y; M[i] = x + y >> 1; S[i] = x - y; }
    for (i = 2; i < n; i++) { a += Math.abs(L[i] - 2 * L[i - 1] + L[i - 2]); b += Math.abs(R[i] - 2 * R[i - 1] + R[i - 2]); c += Math.abs(M[i] - 2 * M[i - 1] + M[i - 2]); d += Math.abs(S[i] - 2 * S[i - 1] + S[i - 2]); }
    var mid = c + d < a + b; w.put(0xfff8, 16); w.put(7, 4); w.put(10, 4); w.put(mid ? 10 : 1, 4); w.put(4, 3); w.put(0, 1); number(w, f++); w.put(n - 1, 16); w.put(crc8(w.d, from, w.n), 8);
    channel(w, mid ? M : L, n, 16); channel(w, mid ? S : R, n, mid ? 17 : 16); w.even(); w.put(crc16(w.d, from, w.n), 16); at += n; return false;
  } }; return P;
}
// Opens what pack made. Call step() until it gives true; then sound is there. A file that is damaged gives an error.
function open(d) {
  var p = 0, v = 0, k = 0, at = 0, bad = function () { throw new Error("not a track"); };
  function get(n) { if (n > 16) { var h = get(n - 16); return h * 65536 + get(16); } while (k < n) { if (p >= d.length) bad(); v = (v & 0xffff) << 8 | d[p++]; k += 8; } k -= n; return v >>> k & (1 << n) - 1; }
  function signed(n) { var x = get(n), h = Math.pow(2, n - 1); return x >= h ? x - 2 * h : x; }
  function zeros() { var q = 0; for (;;) { if (!k) { if (p >= d.length) bad(); v = d[p++]; k = 8; } var x = v & (1 << k) - 1; if (!x) { q += k; k = 0; continue; } var z = Math.clz32(x) - (32 - k); k -= z + 1; return q + z; } }
  if (!d || d.length < 42 || d[0] !== 0x66 || d[1] !== 0x4c || d[2] !== 0x61 || d[3] !== 0x43) bad(); p = 18; if (get(20) !== RATE || get(3) !== 1 || get(5) !== 15) bad(); get(4); var N = get(16) * 65536 + get(16); p = 42; k = 0;
  if (N > RATE * 3600 || N > (d.length - 42) * BLOCK) bad(); var L = new Float32Array(N), R = new Float32Array(N), A = new Int32Array(BLOCK), B = new Int32Array(BLOCK);
  function part(x, n, bits) {
    var kind = get(8), i; if (kind === 0) { var c = signed(bits); for (i = 0; i < n; i++) x[i] = c; return; } var o = (kind >> 1) - 8; if (o < 0 || o > 4 || kind & 1 || o > n) bad(); for (i = 0; i < o; i++) x[i] = signed(bits); if (get(2) !== 1) bad();
    var P = get(4), len = n >> P; for (var q = 0; q < 1 << P; q++) { var r = get(5); for (i = q ? q * len : o; i < (q + 1) * len; i++) { var u = zeros() * Math.pow(2, r); if (r) u += get(r); x[i] = u % 2 ? -(u + 1) / 2 : u / 2; } }
    if (o === 1) for (i = 1; i < n; i++) x[i] += x[i - 1]; else if (o === 2) for (i = 2; i < n; i++) x[i] += 2 * x[i - 1] - x[i - 2]; else if (o === 3) for (i = 3; i < n; i++) x[i] += 3 * x[i - 1] - 3 * x[i - 2] + x[i - 3]; else if (o === 4) for (i = 4; i < n; i++) x[i] += 4 * x[i - 1] - 6 * x[i - 2] + 4 * x[i - 3] - x[i - 4];
  }
  var O = { sound: null, done: function () { return N ? at / N : 1; }, step: function () {
    if (at >= N) { O.sound = { l: L, r: R }; return true; } k = 0; var from = p; if (get(16) !== 0xfff8 || get(8) !== 0x7a) bad(); var mid = get(4) === 10; get(4); var u = get(8); for (var m = 64; u >= 128 && u & m; m >>= 1) get(8); var n = get(16) + 1; get(8); if (n > BLOCK || at + n > N) bad();
    part(A, n, 16); part(B, n, mid ? 17 : 16); k = 0; if (p + 2 > d.length || crc16(d, from, p) !== (d[p] << 8 | d[p + 1])) bad(); p += 2;
    for (var i = 0; i < n; i++) { var x = A[i], y = B[i]; if (mid) { var s = 2 * x + (y & 1); x = s + y >> 1; y = s - y >> 1; } L[at + i] = x / 32767; R[at + i] = y / 32767; } at += n; return false;
  } }; return O;
}
// ---- Passwords: PBKDF2 with SHA-256. What is kept cannot be turned back into the password.
var K = [], H0 = [];
(function () { for (var n = 2; K.length < 64; n++) { for (var j = 2; j * j <= n; j++) if (n % j === 0) break; if (j * j <= n) continue; if (H0.length < 8) H0.push((Math.sqrt(n) % 1) * 4294967296 | 0); K.push((Math.cbrt(n) % 1) * 4294967296 | 0); } })();
var W = new Int32Array(64);
function turn(h, m) {
  var i, a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], z = h[7]; for (i = 0; i < 16; i++) W[i] = m[i];
  for (; i < 64; i++) { var x = W[i - 15], y = W[i - 2]; W[i] = W[i - 16] + W[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0; }
  for (i = 0; i < 64; i++) { var t = z + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + W[i] | 0, s = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0; z = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + s | 0; }
  return [h[0] + a | 0, h[1] + b | 0, h[2] + c | 0, h[3] + d | 0, h[4] + e | 0, h[5] + f | 0, h[6] + g | 0, h[7] + z | 0];
}
function utf8(s) { var o = []; s = unescape(encodeURIComponent(s)); for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i)); return o; }
// before: how many bytes were hashed already with h
function digest(h, b, before) { b = b.slice(); var n = (b.length + before) * 8; b.push(128); while (b.length % 64 !== 56) b.push(0); b.push(0, 0, 0, 0, n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255); for (var i = 0; i < b.length; i += 64) { var m = []; for (var j = i; j < i + 64; j += 4) m.push(b[j] << 24 | b[j + 1] << 16 | b[j + 2] << 8 | b[j + 3]); h = turn(h, m); } return h; }
function bytes(h) { var o = []; h.forEach(function (x) { o.push(x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255); }); return o; }
function hex(h) { return bytes(h).map(function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join(""); }
function sha256(s) { return hex(digest(H0, utf8(s), 0)); }
function hash(pass, salt, times) {
  // The same letters, typed in another way on another keyboard, are the same password.
  var k = utf8(pass.normalize ? pass.normalize("NFC") : pass), pad = function (x) { var m = [], q = []; for (var i = 0; i < 64; i++) q.push((k[i] || 0) ^ x); for (i = 0; i < 64; i += 4) m.push(q[i] << 24 | q[i + 1] << 16 | q[i + 2] << 8 | q[i + 3]); return turn(H0, m); }; if (k.length > 64) k = bytes(digest(H0, k, 0));
  var a = pad(0x36), b = pad(0x5c), end = [0x80000000 | 0, 0, 0, 0, 0, 0, 0, 768], u = turn(b, digest(a, utf8(salt).concat([0, 0, 0, 1]), 64).concat(end)), t = u.slice(); for (var i = 1; i < times; i++) { u = turn(b, turn(a, u.concat(end)).concat(end)); for (var j = 0; j < 8; j++) t[j] ^= u[j]; } return hex(t);
}
return { pack: pack, open: open, hash: hash, sha256: sha256, RATE: RATE };
})();
if (typeof module !== "undefined") module.exports = STR;
