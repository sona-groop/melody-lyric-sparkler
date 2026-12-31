// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler for Windows, Android and a web browser: where the songs are kept. As many as the device has room for.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
// Every save goes to IndexedDB, which has room for as many songs as the disk. A small collection is also in localStorage, which
// is written at once, so nothing is lost when the app closes that moment. Each save has a number; the highest is the newest.
const STORE = {
  KEY: "song-spark", LAST: "song-spark-last", seq: 0, ok: false, lost: false, busy: null, next: null, onbad: null,
  db(how, f) { return new Promise((res, rej) => { const late = setTimeout(() => rej(new Error("no answer")), 8000), no = e => { clearTimeout(late); rej(e); }, o = indexedDB.open("melody-songs", 1); o.onupgradeneeded = () => o.result.createObjectStore("save"); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction("save", how), q = f(t.objectStore("save")); t.oncomplete = () => { clearTimeout(late); o.result.close(); res(q.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; }; }); },
  async load() {
    let small = null, big = null, last = 0; try { last = +localStorage.getItem(this.LAST) || 0; small = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { small = null; }
    try { const t = await this.db("readonly", s => s.get("all")); this.ok = true; big = t ? JSON.parse(t) : null; } catch (e) { console.log("songs: " + e); }
    const n = x => x && x.seq || 0, best = big && (!small || n(big) >= n(small)) ? big : small; this.seq = Math.max(n(big), n(small), last);
    // The newest save is known but cannot be read now: nothing may be written over it.
    this.lost = last > n(best); return best;
  },
  save(store) {
    if (this.lost) return; const text = JSON.stringify(Object.assign({}, store, { seq: ++this.seq })); let small = false;
    try { if (text.length < 4e6) { localStorage.setItem(this.KEY, text); small = true; } else localStorage.removeItem(this.KEY); } catch (e) { small = false; }
    if (!small && !this.ok) { this.bad("no room"); return; } this.next = { text, small, seq: this.seq }; if (this.ok && !this.busy) this.busy = this.write(); else if (!this.ok) this.mark(this.seq);
  },
  mark(n) { try { localStorage.setItem(this.LAST, String(n)); } catch (e) { /* no room */ } },
  // One at a time; when more changes come, only the newest is written.
  async write() { while (this.next) { const x = this.next; this.next = null; try { await this.db("readwrite", s => s.put(x.text, "all")); this.mark(x.seq); } catch (e) { if (x.small) this.mark(x.seq); else this.bad(e); } } this.busy = null; },
  bad(e) { console.log("not saved: " + e); if (this.onbad) this.onbad(); }
};
// Android can bring an answer before the app is there.
window.appLate = (ok, data) => { window.appLateWord = [ok, data]; };
STORE.load().catch(() => null).then(x => { STORE.first = x; const s = document.createElement("script"); s.src = "app.js"; document.body.appendChild(s); });
