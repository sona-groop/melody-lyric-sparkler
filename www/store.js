// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Sparkler for Windows, Android and a web browser: where the songs are kept. As many as the device has room for.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
// Every save goes to IndexedDB, which has room for as many songs as the disk. A small collection is also in localStorage, which
// is written at once, so nothing is lost when the app closes that moment. Each save has a number; the highest is the newest.
// Everyone who signs in has a place of their own: slot. The first account has the place "", where the songs always were.
const makeStore = slot => ({
  KEY: "song-spark" + (slot ? "-" + slot : ""), LAST: "song-spark-last" + (slot ? "-" + slot : ""), ALL: "all" + (slot ? "-" + slot : ""), slot, fine: true, seq: 0, ok: false, lost: false, busy: null, next: null, onbad: null,
  db(how, f) { return new Promise((res, rej) => { const late = setTimeout(() => rej(new Error("no answer")), 8000), no = e => { clearTimeout(late); rej(e); }, o = indexedDB.open("melody-songs", 1); o.onupgradeneeded = () => o.result.createObjectStore("save"); o.onerror = () => no(o.error); o.onsuccess = () => { const t = o.result.transaction("save", how), q = f(t.objectStore("save")); t.oncomplete = () => { clearTimeout(late); o.result.close(); res(q.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; }; }); },
  async load() {
    let small = null, big = null, last = 0; try { last = +localStorage.getItem(this.LAST) || 0; small = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { small = null; }
    try { const t = await this.db("readonly", s => s.get(this.ALL)); this.ok = true; big = t ? JSON.parse(t) : null; } catch (e) { console.log("songs: " + e); }
    const n = x => x && x.seq || 0, best = big && (!small || n(big) >= n(small)) ? big : small; this.seq = Math.max(n(big), n(small), last);
    // The newest save is known but cannot be read now: nothing may be written over it.
    this.lost = last > n(best); if (this.lost) this.fine = false; return best;
  },
  save(store) {
    if (this.lost) return; this.fine = true; const text = JSON.stringify(Object.assign({}, store, { seq: ++this.seq })); let small = false;
    try { if (text.length < 4e6) { localStorage.setItem(this.KEY, text); small = true; } else localStorage.removeItem(this.KEY); } catch (e) { small = false; }
    if (!small && !this.ok) { this.bad("no room"); return; } this.next = { text, small, seq: this.seq }; if (this.ok && !this.busy) this.busy = this.write(); else if (!this.ok) this.mark(this.seq);
  },
  mark(n) { try { localStorage.setItem(this.LAST, String(n)); } catch (e) { /* no room */ } },
  // One at a time; when more changes come, only the newest is written.
  async write() { while (this.next) { const x = this.next; this.next = null; try { await this.db("readwrite", s => s.put(x.text, this.ALL)); this.mark(x.seq); } catch (e) { if (x.small) this.mark(x.seq); else this.bad(e); } } this.busy = null; },
  bad(e) { this.fine = false; console.log("not saved: " + e); if (this.onbad) this.onbad(); },
  // Saves are written one after another; this waits for the last one, and tells if it worked.
  async sure() { while (this.busy) await this.busy; return this.fine && !this.lost; },
  async drop() { while (this.busy) await this.busy; try { localStorage.removeItem(this.KEY); localStorage.removeItem(this.LAST); } catch (e) { /* no place */ } if (this.ok) await this.db("readwrite", s => s.delete(this.ALL)).catch(() => {}); }
});
// Who can sign in here: small, and in both places too.
const PEOPLE = {
  KEY: "melody-people", seq: 0, at: makeStore(""), busy: Promise.resolve(),
  async load() { let a = null, b = null; try { a = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { a = null; } try { const t = await this.at.db("readonly", s => s.get("people")); b = t ? JSON.parse(t) : null; } catch (e) { b = null; } const n = x => x && x.seq || 0, x = n(b) > n(a) ? b : a || b; this.seq = n(x); return x; },
  save(x) { const text = JSON.stringify(Object.assign({}, x, { seq: ++this.seq })); let small = true; try { localStorage.setItem(this.KEY, text); } catch (e) { small = false; } this.busy = this.busy.then(() => this.at.db("readwrite", s => s.put(text, "people"))).catch(e => { if (!small) this.at.bad(e); }); }
};
let STORE = null;
// Android can bring an answer before the app is there.
window.appLate = (ok, data) => { window.appLateWord = [ok, data]; };
PEOPLE.load().catch(() => null).then(async p => { PEOPLE.first = p; const slot = SS.slotOf(p); STORE = makeStore(slot || ""); STORE.first = slot === null ? null : await STORE.load().catch(() => null); const s = document.createElement("script"); s.src = "app.js"; document.body.appendChild(s); });
