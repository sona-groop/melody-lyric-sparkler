// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Sparkling Song Studio for Windows: runs the models of the singer Chiaki, in a process of its own, only while she sings.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { pathToFileURL } = require("url");
const [dir, runner] = process.argv.slice(2), models = {}, kept = {}; let ort = null, emb = null;
async function run({ m, f, k }) {
  if (!ort) {
    ort = await import(pathToFileURL(path.join(runner, "ort.wasm.min.mjs")).href); ort.env.wasm.wasmPaths = "./"; ort.env.wasm.wasmBinary = fs.readFileSync(path.join(runner, "ort-wasm-simd-threaded.wasm")); ort.env.wasm.numThreads = Math.max(1, Math.min(4, os.cpus().length >> 1)); ort.env.logLevel = "error";
    const b = fs.readFileSync(path.join(dir, "embeds", "chiaki.emb")); emb = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  }
  if (!models[m]) models[m] = await ort.InferenceSession.create(fs.readFileSync(m === "vocoder" ? path.join(dir, "dsvocoder", "chiaki_vocoder_2026.12.2.onnx") : path.join(dir, "files", m + ".onnx")), { executionProviders: ["wasm"] });
  const F = {}; for (const n in f) { const v = f[n], T = (t, d) => new ort.Tensor(t, d, v[1]); if (v[0] === "ref") F[n] = kept[v[1]]; else if (v[0] === "emb") { const a = new Float32Array(384 * v[1]); for (let i = 0; i < v[1]; i++) a.set(emb, i * 384); F[n] = new ort.Tensor("float32", a, [1, v[1], 384]); } else F[n] = v[0] === "i" ? T("int64", BigInt64Array.from(v[2], x => BigInt(x))) : v[0] === "b" ? T("bool", Uint8Array.from(v[2])) : T("float32", Float32Array.from(v[2])); }
  const o = await models[m].run(F), r = {}; for (const n in o) { if (k && k[n]) kept[k[n]] = o[n]; else r[n] = o[n].data; } return r;
}
process.parentPort.on("message", async e => { const q = e.data; try { process.parentPort.postMessage({ n: q.n, r: await run(q) }); } catch (err) { process.parentPort.postMessage({ n: q.n, bad: String(err).slice(0, 300) }); } });
