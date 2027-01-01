// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Sparkler for Linux: GTK 3, run with GJS. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The app itself (song.js), the lyrics, the tunes and the sounds are shared with Windows, Android and the web,
// in ../www. This file shows the pages, plays with GStreamer, speaks, copies and saves.
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.MelodySparkler";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("BP_SILENT");   // tests: no speech, and every sound goes to a silent output
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const { SST, CSY, SSY, STR, SS } = (0, eval)(["dict.js", "words.js", "lyrics.js", "theory.js", "synth.js", "voice.js", "neural.js", "yourvoice.js", "genre.js", "tune.js", "ai.js", "track.js", "song.js"].map(f => readText(GLib.build_filenamev([WWW, f])).replace(/^if \(typeof module.*$/m, "")).join("\n;\n") + "\n;({ SST, CSY, SSY, STR, SS })");

// ---- Files
// The app was called Song Spark before 1.2.0. Your songs and settings stay in that folder.
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "song-spark"]), PEOPLE = GLib.build_filenamev([CONFIG_DIR, "people.json"]), KEYFILE = GLib.build_filenamev([CONFIG_DIR, "ai-key"]);
const CACHE_DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), "melody-sparkler", String(new Gio.Credentials().get_unix_pid())]);
const MUSIC_DIR = GLib.build_filenamev([GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC) || GLib.build_filenamev([GLib.get_home_dir(), "Music"]), "Melody Sparkler"]);
// Everyone who signs in has a place of their own: slot. The first account has the place "", where the songs always were.
let SLOT = "", SAVE = "", VOICES = "", TRACKS = "";
function readJson(path) { try { return JSON.parse(readText(path)); } catch (e) { return null; } }
function writePeople(v) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(PEOPLE + ".new", JSON.stringify(v)); GLib.chmod(PEOPLE + ".new", 0o600); GLib.rename(PEOPLE + ".new", PEOPLE); } catch (e) { logError(e, "people"); } }
function loadSave() { try { return JSON.parse(readText(SAVE)); } catch (e) { return null; } }
function writeSave(v) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(SAVE + ".new", JSON.stringify(v)); GLib.rename(SAVE + ".new", SAVE); return true; } catch (e) { logError(e, "not saved"); return false; } }
// The key for the AI has a file of its own that only you can read. It is not in the save file.
// Your own recordings, and the singer Chiaki, each in a folder of their own.
// Recordings and Chiaki stay in the folder with the name of the app from 1.2.0 to 1.4.0.
const DATA_DIR = GLib.build_filenamev([GLib.get_user_data_dir(), "song-shaker"]), CHIAKI = GLib.build_filenamev([DATA_DIR, "chiaki-1.8.3"]), PYTHON = GLib.getenv("MELODY_SPARKLER_PYTHON") || "python3";
const placeFiles = slot => { const end = slot ? "-" + slot : ""; return [GLib.build_filenamev([CONFIG_DIR, "save" + end + ".json"]), GLib.build_filenamev([DATA_DIR, "recordings" + end]), GLib.build_filenamev([DATA_DIR, "tracks" + end])]; };
function usePlace(slot) { SLOT = slot; [SAVE, VOICES, TRACKS] = placeFiles(slot); } usePlace("");
// Only the files that this app made there, and then the empty folder.
function dropPlace(slot) {
  const [save, voices, tracks] = placeFiles(slot); for (const [dir, re] of [[voices, /^v[0-9a-z]+\.wav$/], [tracks, /^t[0-9a-z]+\.flac$/]]) { cleanFolder(dir, re, []); try { Gio.File.new_for_path(dir).delete(null); } catch (e) { /* none, or something else is in it */ } } try { Gio.File.new_for_path(save).delete(null); } catch (e) { /* none */ }
}
function cleanFolder(dir, re, keep) { try { const d = Gio.File.new_for_path(dir), l = d.enumerate_children("standard::name", 0, null); let i; while ((i = l.next_file(null))) { const n = i.get_name(); if (re.test(n) && keep.indexOf(n.replace(/\.\w+$/, "")) < 0) d.get_child(n).delete(null); } } catch (e) { /* there are none */ } }
const trackFile = id => GLib.build_filenamev([TRACKS, id + ".flac"]);
const voiceFile = id => GLib.build_filenamev([VOICES, id + ".wav"]);
const cleanVoices = keep => cleanFolder(VOICES, /^v[0-9a-z]+\.wav$/, keep), cleanTracks = keep => cleanFolder(TRACKS, /^t[0-9a-z]+\.flac$/, keep);
function writeKey(k) {
  const f = Gio.File.new_for_path(KEYFILE); if (!k) { try { f.delete(null); } catch (e) { /* there is none */ } return; } GLib.mkdir_with_parents(CONFIG_DIR, 0o700);
  const s = f.replace(null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null); s.write_all(new TextEncoder().encode(k + "\n"), null); s.close(null); GLib.chmod(KEYFILE, 0o600);
}
function screenReaderRunning() { try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); return parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { return false; } }

// ---- Speaking: through your screen reader, or with the computer's own voice
class Speaker {
  constructor() {
    this.pipe = null; this.proc = null; this.waiting = {}; this.next = 1;
    if (SILENT) return;
    try {
      this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
      this.pipe = this.proc.get_stdin_pipe(); this.out = new Gio.DataInputStream({ base_stream: this.proc.get_stdout_pipe() }); this.listen();
    } catch (e) { this.proc = null; }
  }
  listen() {
    this.out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let line = null; try { [line] = s.read_line_finish_utf8(r); } catch (e) { line = null; }
      if (line === null) { for (const k in this.waiting) this.waiting[k](); this.waiting = {}; return; }
      const m = /^DONE (\d+)$/.exec(line); if (m && this.waiting[m[1]]) { const f = this.waiting[m[1]]; delete this.waiting[m[1]]; f(); }
      this.listen();
    });
  }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate) { this.send("SAY " + Math.round(175 * (rate || 1)) + " " + (urgent ? 1 : 0) + " " + String(text).replace(/\s+/g, " ")); }
  // The screen reader says it (on Sona, Linda takes it from the agent speech socket). The helper falls back to the computer voice.
  reader(text, rate) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READER " + id + " " + Math.round(175 * (rate || 1)) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  read(text, rate, pitch) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READP " + id + " " + Math.round(175 * (rate || 1)) + " " + Math.round(pitch || 0) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- Sound, with GStreamer. Everything is made by the app as uncompressed WAV files in the cache folder.
class Sounds {
  constructor(win) { this.win = win; this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null; this.idle = []; this.shots = new Set(); this.n = 0; this.cur = null; this.song = null; if (this.ok) GLib.mkdir_with_parents(CACHE_DIR, 0o700); }
  volume() { return this.win.G.S.volume / 80; }
  bin() { const pb = Gst.ElementFactory.make("playbin", null); if (pb && SILENT) { const sink = Gst.ElementFactory.make("fakesink", null); sink.set_property("sync", true); pb.set_property("audio-sink", sink); } return pb; }
  // Players are used again, so a long evening never runs out of open files.
  shot(path, vol) {
    let pb = this.idle.pop();
    if (!pb) { pb = this.bin(); if (!pb) return null; const bus = pb.get_bus(); bus.add_signal_watch(); bus.connect("message", (_b, m) => { if (m.type === Gst.MessageType.EOS || m.type === Gst.MessageType.ERROR) this.halt(pb); }); }
    if (this.shots.size > 10) this.halt(this.shots.values().next().value);
    pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.min(1.5, vol)); this.shots.add(pb); pb.set_state(Gst.State.PLAYING); return pb;
  }
  halt(pb) { if (!pb || !this.shots.has(pb)) return; this.shots.delete(pb); pb.set_state(Gst.State.NULL); this.idle.push(pb); if (this.note === pb) this.note = null; }
  once(sound) { if (!this.ok) return; if (this.note) this.halt(this.note); this.n = (this.n + 1) % 8; const p = GLib.build_filenamev([CACHE_DIR, "line" + this.n + ".wav"]); GLib.file_set_contents(p, CSY.wavFloat(sound)); this.note = this.shot(p, this.volume()); }
  ui(name) { if (!this.ok) return; const p = GLib.build_filenamev([CACHE_DIR, "ui-" + name + ".wav"]); if (!GLib.file_test(p, GLib.FileTest.EXISTS)) GLib.file_set_contents(p, CSY.wavFloat(CSY.ui(name))); this.shot(p, this.volume() * 0.7); }
  // The finished song waits in one file; it can start anywhere.
  keep(sound) { this.stop(); this.raw = sound; this.song = CSY.wav24(sound); if (this.ok) { this.path = GLib.build_filenamev([CACHE_DIR, "song.wav"]); GLib.file_set_contents(this.path, this.song); } }
  play(from) {
    this.stop(); if (this.note) this.halt(this.note); if (!this.ok || !this.song) return; const pb = this.bin(); if (!pb) return;
    const l = { pb, from, going: false, gone: false }, bus = l.bus = pb.get_bus(); pb.set_property("uri", GLib.filename_to_uri(this.path, null)); pb.set_property("volume", Math.min(1.5, this.volume())); bus.add_signal_watch(); this.cur = l;
    l.watch = bus.connect("message", (_b, m) => {
      if (l.gone) return;
      if (m.type === Gst.MessageType.ASYNC_DONE && !l.going) { l.going = true; if (from > 0.05) pb.seek_simple(Gst.Format.TIME, Gst.SeekFlags.FLUSH | Gst.SeekFlags.ACCURATE, Math.floor(from * Gst.SECOND)); pb.set_state(Gst.State.PLAYING); }
      else if (m.type === Gst.MessageType.EOS || m.type === Gst.MessageType.ERROR) { if (this.win.taking) { this.win.finish(true); return; } this.stop(); this.win.run(SS.act(this.win.G, "ended")); }
    });
    pb.set_state(Gst.State.PAUSED);
  }
  position() { const l = this.cur; if (!l) return this.last || 0; const [ok, t] = l.pb.query_position(Gst.Format.TIME); return ok && l.going ? Math.max(t / Gst.SECOND, 0) : l.from; }
  loud(x) { if (this.cur) this.cur.pb.set_property("volume", Math.min(1.5, this.volume() * x)); }
  stop() { const l = this.cur; if (!l) return; l.gone = true; this.cur = null; l.pb.set_state(Gst.State.NULL); l.bus.disconnect(l.watch); l.bus.remove_signal_watch(); }
  close() { this.stop(); for (const pb of [...this.shots]) this.halt(pb); try { const d = Gio.File.new_for_path(CACHE_DIR), list = d.enumerate_children("standard::name", 0, null); let i; while ((i = list.next_file(null))) d.get_child(i.get_name()).delete(null); d.delete(null); } catch (e) { /* nothing there */ } }
}

// ---- The microphone. It is only on between start and stop. What it hears goes to a file in the cache folder first.
class Mic {
  constructor() { this.path = GLib.build_filenamev([CACHE_DIR, "mic.raw"]); }
  // Gives back false when there is no microphone.
  start() {
    this.stop(); const test = GLib.getenv("BP_MIC"); if (Gst === null || (SILENT && !test)) return false;
    // The tests have a sound file in place of a microphone.
    const src = test ? `filesrc location="${test}" ! wavparse ! audioconvert ! audioresample ! audio/x-raw,format=S16LE,rate=48000,channels=1 ! identity sync=true` : (Gst.ElementFactory.find("pulsesrc") ? "pulsesrc buffer-time=100000 latency-time=10000" : "autoaudiosrc") + " ! audioconvert ! audioresample ! audio/x-raw,format=S16LE,rate=48000,channels=1";
    try { GLib.file_set_contents(this.path, ""); GLib.chmod(this.path, 0o600); this.pipe = Gst.parse_launch(src + ` ! filesink buffer-mode=2 sync=false append=true location="${this.path}"`); if (this.pipe.set_state(Gst.State.PLAYING) === Gst.StateChangeReturn.FAILURE) throw new Error("no microphone"); this.file = Gio.File.new_for_path(this.path).read(null); this.odd = null; this.all = []; this.n = 0; return true; } catch (e) { logError(e, "microphone"); this.stop(); return false; }
  }
  // What came since the last time, as numbers.
  more() {
    if (!this.file) return new Float32Array(0); const got = []; for (;;) { const b = this.file.read_bytes(1 << 18, null).get_data(); if (!b || !b.length) break; got.push(b); if (b.length < 1 << 18) break; }
    let len = got.reduce((a, b) => a + b.length, this.odd === null ? 0 : 1); const all = new Uint8Array(len + (len & 1)); let at = 0; if (this.odd !== null) all[at++] = this.odd; for (const b of got) { all.set(b, at); at += b.length; } this.odd = len & 1 ? all[len - 1] : null; len -= len & 1;
    const v = new Int16Array(all.buffer, 0, len >> 1), x = new Float32Array(v.length); for (let i = 0; i < v.length; i++) x[i] = v[i] / 32768; if (x.length) { this.all.push(x); this.n += x.length; } return x;
  }
  sound(from) { const x = new Float32Array(this.n); let at = 0; for (const b of this.all) { x.set(b, at); at += b.length; } return x.subarray(Math.min(x.length, from || 0)); }
  broken() { const m = this.pipe && this.pipe.get_bus().pop_filtered(Gst.MessageType.ERROR); return !!m; }
  stop() { if (this.pipe) this.pipe.set_state(Gst.State.NULL); this.pipe = null; if (this.file) { try { this.file.close(null); } catch (e) { /* closed */ } this.file = null; try { Gio.File.new_for_path(this.path).delete(null); } catch (e) { /* gone */ } } }
}

// ---- Chiaki: a helper runs her models, only while she sings.
class Singer {
  static ready() { return GLib.file_test(GLib.build_filenamev([CHIAKI, "terms.txt"]), GLib.FileTest.EXISTS); }
  open() { if (this.proc) return; this.proc = Gio.Subprocess.new([PYTHON, GLib.build_filenamev([HERE, "singer_helper.py"]), "run", CHIAKI], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE); this.put = this.proc.get_stdin_pipe(); this.out = new Gio.DataInputStream({ base_stream: this.proc.get_stdout_pipe(), buffer_size: 1 << 20 }); }
  // One question at a time; the song asks for the next one when the answer is there.
  run(m, f, k) {
    this.open(); const pack = v => v[2] instanceof Float32Array ? [v[0], v[1], GLib.base64_encode(new Uint8Array(v[2].buffer, v[2].byteOffset, v[2].byteLength))] : v, q = { m, f: {}, k: k || {} }; for (const n in f) q.f[n] = pack(f[n]);
    return new Promise((res, rej) => {
      const bad = e => { this.close(); rej(e); };
      const put = b => this.put.write_bytes_async(b, GLib.PRIORITY_DEFAULT, null, (s, r) => { try { const n = s.write_bytes_finish(r), all = b.get_size(); if (n < all) put(GLib.Bytes.new_from_bytes(b, n, all - n)); } catch (e) { bad(e); } });
      put(new GLib.Bytes(new TextEncoder().encode(JSON.stringify(q) + "\n")));
      this.out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => { try { const [l] = s.read_line_finish_utf8(r), o = l && JSON.parse(l); if (!o) throw new Error("Chiaki cannot sing"); for (const n in o) { const b = GLib.base64_decode(o[n]); o[n] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } res(o); } catch (e) { bad(e); } });
    });
  }
  close() { if (this.proc) this.proc.force_exit(); this.proc = null; }
}

// ---- The window
const KEYS = { Up: "up", Down: "down", Left: "left", Right: "right", KP_Up: "up", KP_Down: "down", KP_Left: "left", KP_Right: "right", space: "space", Return: "enter", KP_Enter: "enter", Escape: "escape", Home: "home", End: "end", Delete: "delete", BackSpace: "backspace", Page_Up: "pageup", Page_Down: "pagedown", F1: "f1", F2: "f2", F3: "f3", F4: "f4", comma: ",", period: "." };
class Win {
  constructor(app) {
    this.reader = !SILENT && screenReaderRunning();
    const who = readJson(PEOPLE), slot = SS.slotOf(who); usePlace(slot || ""); this.keeps = [];
    this.G = SS.newApp(slot === null ? null : loadSave(), { name: "linux", canQuit: true, local: true, mic: Gst !== null, neural: true, chiaki: Singer.ready() ? "ready" : "none", hasKey: GLib.file_test(KEYFILE, GLib.FileTest.EXISTS), position: () => this.sounds.position(), saveTo: "The file goes in " + MUSIC_DIR + "." }, who);
    this.speaker = new Speaker(); this.sounds = new Sounds(this); this.mic = new Mic(); this.singer = new Singer(); this.nodes = []; this.zones = {}; this.shape = ""; this.shownPv = 0; this.spoken = [];
    this.win = new Gtk.ApplicationWindow({ application: app, title: SS.NAME, default_width: 980, default_height: 860 });
    this.css = new Gtk.CssProvider(); Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL }); this.holder = new Gtk.Stack({ vexpand: true });
    this.statusLabel = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true, lines: 3, ellipsize: 3 }); this.statusLabel.get_style_context().add_class("status");
    outer.pack_start(this.holder, true, true, 0); outer.pack_start(this.statusLabel, false, false, 0); this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev)); this.win.connect("set-focus", (_w, w) => this.onFocus(w)); this.win.connect("delete-event", () => { this.quit(); return false; });
    this.run(SS.start(this.G)); this.win.show_all();
    this.beat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => { this.markNow(); return true; });
  }
  mode() { const t = this.G.S.talk; return t === "auto" ? (this.reader ? "reader" : "voice") : t; }
  status(t) { this.statusLabel.set_text(t); }
  duck(text) {
    if (!this.G.S.duck || !this.sounds.cur || this.mode() === "off") return; this.sounds.loud(0.3); if (this.ducked) GLib.source_remove(this.ducked);
    this.ducked = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.min(6000, 600 + text.split(/\s+/).length * 330), () => { this.ducked = 0; this.sounds.loud(1); return false; });
  }
  speak(text, urgent) { if (GLib.getenv("BP_SAY")) print("SAY " + text); this.spoken.push(text); if (this.spoken.length > 200) this.spoken.shift(); this.speaker.say(text, urgent, this.G.S.rate); }
  say(text, urgent, force) { this.status(text); this.duck(text); const m = this.mode(); if (m === "reader") { this.spoken.push(text); this.speaker.reader(text, this.G.S.rate); } else if (m === "voice" || force) this.speak(text, urgent); }
  name(w, name, desc) { const a = w.get_accessible(); if (a) { if (name) Atk.Object.prototype.set_name.call(a, name); if (desc) Atk.Object.prototype.set_description.call(a, desc); } return w; }
  applyStyle() {
    const S = this.G.S, size = S.large ? 24 : 17, c = S.contrast;
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } button { padding: 7px; } .cell { padding: 6px 4px; } .cell .big { font-size: ${size + 5}px; font-weight: bold; } .cell .sub { font-size: ${size - 3}px; } textview, textview text { font-size: ${size}px; }` + (c
      ? "window, scrolledwindow, viewport, box, grid, label, textview, textview text { background: #000; color: #fff; } button, combobox button, entry { background: #000; color: #ffde00; border: 3px solid #ffde00; } button label, button box { background: transparent; color: inherit; } button:focus { background: #ffde00; color: #000; } .sel { border: 5px double #fff; } .now { border-bottom: 9px solid #00e5ff; }"
      : "window, viewport { background: #f3f7f7; color: #10262b; } textview text { background: #fff; color: #10262b; } button { background: #fff; color: #10262b; border: 2px solid #0f5c66; border-radius: 10px; } button:focus { background: #d5eef0; outline: 4px solid #b3400a; } .status { background: #d3e6e8; color: #10262b; } .main { background: #0f5c66; } .main label { color: #fff; } .main:focus { background: #08363c; } .main:focus label { color: #fff; } .sel { background: #ffe2a8; border-width: 4px; } .sel label { color: #10262b; } .now { border-bottom: 9px solid #b3400a; }"));
  }
  // ---- What the app asks for
  run(evs, fromRow) {
    this.said = false; const G = this.G;
    for (const e of evs || []) {
      if (e.say) { this.say(e.say, e.urgent || !this.said, e.force); this.said = true; }
      if (e.status) this.status(e.status);
      if (e.ui) this.sounds.ui(e.ui);
      if (e.stop) this.sounds.stop();
      if (e.play) this.sounds.play(e.play.from);
      if (e.once) this.sounds.once(SST.render(e.once));
      if (e.unmake) { this.job = null; this.singer.close(); }
      if (e.recs) cleanVoices(e.recs);
      if (e.tracks) cleanTracks(e.tracks);
      if (e.keep) this.keepTrack(e.keep, this.sounds.raw);
      if (e.open) this.openTrack(e.open);
      if (e.unopen) this.opening = null;
      if (e.untrack) { try { Gio.File.new_for_path(trackFile(e.untrack)).delete(null); } catch (err) { /* gone */ } }
      if (e.people) writePeople(e.people);
      if (e.enter !== undefined) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (this.closed) return false; if (G.dirty) this.persist(); usePlace(e.enter); this.run(SS.act(G, "u:entered", { data: loadSave() })); return false; });
      if (e.drop !== undefined) dropPlace(e.drop);
      if (e.keepnow) { const ok = this.persist(); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (!this.closed) this.run(SS.act(G, "now:done", ok)); return false; }); }
      if (e.unrec) this.finish(e.unrec === "keep");
      if (e.rec) this.record(e.rec);
      if (e.hearrec) { const x = this.take(e.hearrec); if (x) this.sounds.once({ l: x, r: x }); }
      if (e.chiaki) this.getChiaki(e.chiaki);
      if (e.key !== undefined) { try { writeKey(e.key); } catch (err) { logError(err, "key"); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this.run(SS.act(G, "ai:lost")); return false; }); } }
      if (e.unai) this.stopAI();
      if (e.ai) this.askAI(e.ai);
      if (e.make) this.makeSong(e.make);
      if (e.volume) this.sounds.loud(1);
      if (e.clip) Gtk.Clipboard.get_default(Gdk.Display.get_default()).set_text(e.clip, -1);
      if (e.save) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => { this.saveFile(e); return false; });
      if (e.saveall) this.saveAll(e.saveall);
      if (e.quit) { GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this.quit(); return false; }); }
    }
    this.sounds.raw = null; if (G.dirty) this.persist();
    const style = G.S.large + "," + G.S.contrast; if (this.styled !== style) { this.styled = style; this.applyStyle(); }
    const zone = SS.takeFocus(G); this.coming = zone && !fromRow; if (G.pv !== this.shownPv) this.render(); this.coming = false;
    if (zone) { if (fromRow && this.zones[zone]) this.roll(zone); else this.focusCell(zone); }
  }
  persist() { this.G.dirty = false; return this.G.gate || writeSave(this.G.store); }
  // ---- My tracks: the sound of every finished song, packed as FLAC, a little at a time.
  slowly(job, then, going, soon) { GLib.timeout_add(soon ? GLib.PRIORITY_DEFAULT : GLib.PRIORITY_DEFAULT_IDLE, 5, () => { if (this.closed || !going()) return false; try { const t = GLib.get_monotonic_time(); while (GLib.get_monotonic_time() - t < 12000) if (job.step()) { then(job); return false; } } catch (e) { logError(e, "track"); then(null); return false; } return true; }); }
  keepTrack(id, sound) { this.keeps.push({ id, job: STR.pack(sound) }); if (this.keeps.length === 1) this.nextKeep(); }
  nextKeep() { const k = this.keeps[0]; if (k) this.slowly(k.job, job => { const r = this.keptTrack(k, job); this.keeps.shift(); this.nextKeep(); this.run(SS.act(this.G, "track:kept", r)); }, () => true); }
  keptTrack(k, job) { let ok = false; if (job) try { GLib.mkdir_with_parents(TRACKS, 0o700); GLib.file_set_contents(trackFile(k.id), job.bytes); GLib.chmod(trackFile(k.id), 0o600); ok = true; } catch (e) { logError(e, "track"); } return { id: k.id, ok, size: ok ? job.bytes.length : 0 }; }
  openTrack(id) {
    const me = this.opening = {}, done = job => { if (this.opening !== me) return; this.opening = null; let ok = false; if (job) try { this.job = null; this.sounds.keep(job.sound); ok = true; } catch (e) { logError(e, "track"); } this.run(SS.act(this.G, "track:opened", { id, ok })); };
    let job = null; try { job = STR.open(GLib.file_get_contents(trackFile(id))[1]); } catch (e) { logError(e, "track"); } if (job) this.slowly(job, done, () => this.opening === me, true); else GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { done(null); return false; });
  }
  // The song is made a little at a time, so the window and the screen reader go on working.
  makeSong(plan) {
    const me = this.job = {}; let shown = 0; const going = () => !this.closed && this.job === me, bad = e => { if (!going()) return; logError(e, "making"); this.job = null; this.singer.close(); this.run(SS.act(this.G, "made", false)); }, rest = () => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 4, () => { r(); return false; }));
    const kind = plan.guide ? null : (SST.who(plan.singer) || {}).kind, share = kind === "neural" ? 0.9 : kind ? 0.5 : 0, tell = part => { const pct = Math.floor(part * 10) * 10; if (pct !== shown && going()) { shown = pct; this.run(SS.act(this.G, "progress", pct)); } };
    const env = this.env = this.env || {}; Object.assign(env, { going, rest, progress: p => tell(p * share), take: id => Promise.resolve(this.take(id)), run: Singer.ready() && kind ? (m, f, k) => this.singer.run(m, f, k) : null });
    rest().then(() => SST.voices(plan, env)).then(ok => {
      this.singer.close(); if (!ok || !going()) return; const job = SST.job(plan);
      GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 5, () => {
        if (!going()) return false; let ok = false;
        try { const t = GLib.get_monotonic_time(); while (!ok && GLib.get_monotonic_time() - t < 30000) ok = job.step(); if (ok) this.sounds.keep(job.sound); } catch (e) { bad(e); return false; }
        if (ok) { this.job = null; this.run(SS.act(this.G, "made", true)); return false; } tell(share + job.done() * (1 - share)); return true;
      });
    }).catch(bad);
  }
  // ---- Recording. A line: the app says it, a beep, you read, and silence ends it. A song: the band plays, and you sing.
  take(id) { try { return SSY.unpack(GLib.file_get_contents(voiceFile(id))[1]); } catch (e) { return null; } }
  record(q) {
    this.finish(null); const T = this.taking = { id: q.id, song: q.mode === "song", at: [], from: 0, ear: SSY.ear(), started: 0 }, here = () => !this.closed && this.taking === T, m = this.mode();
    const go = () => {
      if (!here()) return; if (!this.mic.start()) { this.answer(T, { why: "mic" }); return; } const t0 = GLib.get_monotonic_time();
      T.tick = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 40, () => {
        if (!here()) return false; const x = this.mic.more(), late = (GLib.get_monotonic_time() - t0) / 1e6; if (this.mic.broken() || (!this.mic.n && late > 5)) { T.tick = 0; this.answer(T, { why: "mic" }); return false; } if (!this.mic.n) return true;
        // The microphone is on. Now the beep, or the band.
        if (!T.started) { T.started = 1; if (T.song) this.sounds.play(0); else { this.sounds.ui("on"); T.from = this.mic.n + 48000 * 0.35; } return true; }
        if (T.song) { const p = this.sounds.cur && this.sounds.cur.going ? this.sounds.position() : 0; if (p > 0.3) T.at.push(this.mic.n / 48000 - p); else if (!this.sounds.ok && late > 3) { T.tick = 0; this.answer(T, { why: "mic" }); return false; } return true; }
        if (this.mic.n > T.from) { const r = T.ear.feed(this.mic.n - x.length >= T.from ? x : x.subarray(x.length - Math.round(this.mic.n - T.from))); if (r) { T.tick = 0; if (r === "done") { this.sounds.ui("off"); this.finish(true); } else this.answer(T, { ok: false }); return false; } } return true;
      });
    };
    if (!q.text) { go(); return; } this.status(q.text); this.spoken.push(q.text);
    if (m === "off") { go(); return; } (m === "reader" ? this.speaker.reader(q.text, this.G.S.rate) : this.speaker.read(q.text, this.G.S.rate, 0)).then(() => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => { go(); return false; }));
  }
  // keep: true, the recording is finished; false or null, it is thrown away.
  finish(keep) {
    const T = this.taking; if (!T) return; if (!keep) { this.taking = null; if (T.tick) GLib.source_remove(T.tick); this.mic.stop(); this.speaker.stop(); return; }
    this.mic.more(); const x = this.mic.sound(T.from), r = T.started ? SSY.check(x) : { ok: false }; T.at.sort((a, b) => a - b); r.at = T.at.length ? T.at[Math.floor(T.at.length * 0.9)] : 0;
    if (r.ok) { try { GLib.mkdir_with_parents(VOICES, 0o700); GLib.file_set_contents(voiceFile(T.id), SSY.pack(x)); GLib.chmod(voiceFile(T.id), 0o600); } catch (e) { logError(e, "recording"); r.ok = false; } } this.answer(T, r);
  }
  answer(T, r) { this.taking = null; if (T.tick) GLib.source_remove(T.tick); this.mic.stop(); this.sounds.stop(); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (!this.closed) this.run(SS.act(this.G, "rec", Object.assign(r, { id: T.id }))); return false; }); }
  // ---- Chiaki comes to this computer, or goes.
  getChiaki(what) {
    if (this.getting) { this.getting.force_exit(); this.getting = null; }
    if (what !== "get") { this.singer.close(); try { const wipe = f => { if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) { const l = f.enumerate_children("standard::name", Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null); let i; while ((i = l.next_file(null))) wipe(f.get_child(i.get_name())); } f.delete(null); }; for (const d of [CHIAKI + ".new"].concat(what === "drop" ? [CHIAKI] : [])) if (GLib.file_test(d, GLib.FileTest.EXISTS)) wipe(Gio.File.new_for_path(d)); } catch (e) { logError(e, "Chiaki"); } return; }
    const say = (a, v) => { if (!this.closed && this.getting === p) this.run(SS.act(this.G, "chiaki:" + a, v)); }; let p = null, over = false;
    try { GLib.mkdir_with_parents(DATA_DIR, 0o700); p = this.getting = Gio.Subprocess.new([PYTHON, GLib.build_filenamev([HERE, "singer_helper.py"]), "get", CHIAKI], Gio.SubprocessFlags.STDOUT_PIPE); } catch (e) { logError(e, "Chiaki"); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this.run(SS.act(this.G, "chiaki:bad", "runner")); return false; }); return; }
    const out = new Gio.DataInputStream({ base_stream: p.get_stdout_pipe() }), next = () => out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let l = null; try { [l] = s.read_line_finish_utf8(r); } catch (e) { l = null; } if (l === null) { if (!over) say("bad", "offline"); if (this.getting === p) this.getting = null; return; }
      const w = l.split(" "); if (w[0] === "PCT") say("pct", +w[1]); else if (w[0] === "READY") { over = true; say("ready"); } else if (w[0] === "BAD") { over = true; say("bad", w[1]); } next();
    }); next();
  }
  // The AI helper: a small program takes the request there, so the window and the screen reader go on working.
  askAI(q) {
    this.stopAI(); const done = r => { if (this.closed || this.ai !== me) return; this.stopAI(true); this.run(SS.act(this.G, "ai:got", Object.assign(r, { id: q.id }))); }, me = this.ai = { proc: null, tick: GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, q.secs > 1000 ? 60 : 15, () => { this.run(SS.act(this.G, "ai:still")); return true; }) };
    try {
      me.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "ai_helper.py"]), KEYFILE], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
      me.proc.communicate_utf8_async(JSON.stringify(q), null, (p, res) => { let r; try { r = JSON.parse(p.communicate_utf8_finish(res)[1]); } catch (e) { r = { error: "offline" }; } done(r); });
    } catch (e) { logError(e, "ai"); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { done({ error: "offline" }); return false; }); }
  }
  stopAI(over) { const a = this.ai; this.ai = null; if (!a) return; GLib.source_remove(a.tick); if (!over && a.proc) a.proc.force_exit(); }
  act(a, value, fromRow) {
    this.run(SS.act(this.G, a, value, this.values()), fromRow);
  }
  values() { const v = {}; for (const n of this.nodes) if (n.entry || n.area) v[n.id] = this.textOf(n); return v; }
  textOf(n) { return n.entry ? n.entry.get_text() : n.area.get_buffer().text || ""; }
  // Puts a file in the music folder, and never over one that is there already.
  putFile(name, bytes) {
    GLib.mkdir_with_parents(MUSIC_DIR, 0o755); const dot = name.lastIndexOf("."), base = name.slice(0, dot), end = name.slice(dot); let file = name; for (let i = 2; GLib.file_test(GLib.build_filenamev([MUSIC_DIR, file]), GLib.FileTest.EXISTS); i++) file = base + " " + i + end;
    GLib.file_set_contents(GLib.build_filenamev([MUSIC_DIR, file]), bytes); return file;
  }
  saveFile(e) {
    let answer; try { answer = "Saved as " + this.putFile(e.name, e.save === "wav" ? this.sounds.song : e.save === "flac" ? GLib.file_get_contents(trackFile(e.track))[1] : e.save === "mid" ? SST.midi(e.plan) : new TextEncoder().encode(e.text)) + ", in the folder Melody Sparkler in your music folder."; } catch (err) { logError(err, "save"); answer = "Sorry, the file could not be saved."; }
    this.run(SS.act(this.G, "saved", answer));
  }
  // All tracks, one at a time, so the window goes on working. The answer tells how many really came.
  saveAll(list) {
    let i = 0, n = 0; GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 10, () => {
      if (this.closed) return false; if (i < list.length) { const x = list[i++]; try { this.putFile(x.name, GLib.file_get_contents(trackFile(x.id))[1]); n++; } catch (e) { logError(e, "save"); } return true; }
      this.run(SS.act(this.G, "saved", (n === list.length ? "Saved all " + n : "Saved " + n + " of " + list.length) + " tracks, in the folder Melody Sparkler in your music folder.")); return false;
    });
  }
  // ---- The page. When only something on it changed, only that is changed, so a screen reader stays where it is.
  cellFor(zone, i) {
    const b = new Gtk.Button({ can_focus: false }), box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, valign: Gtk.Align.CENTER }), big = new Gtk.Label({ wrap: true, justify: 2 }), sub = new Gtk.Label({ wrap: true, justify: 2 });
    big.get_style_context().add_class("big"); sub.get_style_context().add_class("sub"); box.add(big); box.add(sub); b.add(box); b.get_style_context().add_class("cell");
    const c = { b, big, sub, i, zone, it: null }; b._cell = c; b.connect("clicked", () => this.act("cell:" + zone, c.i)); return c;
  }
  fillCell(c, it, list) {
    const left = list; c.it = it; c.big.set_text(it.text); c.sub.set_text(it.sub || ""); c.sub.set_visible(!!it.sub); c.sub.set_no_show_all(!it.sub); for (const l of [c.big, c.sub]) l.set_xalign(left ? 0 : 0.5);
    this.name(c.b, it.label); const s = c.b.get_style_context(); for (const k of ["sel"]) it[k] ? s.add_class(k) : s.remove_class(k);
  }
  fillZone(z, it) {
    const cur = SS.zoneCur(this.G, it.id);
    if (z.cells.length !== it.cells.length) { while (z.cells.length > it.cells.length) z.cells.pop().b.destroy(); while (z.cells.length < it.cells.length) { const c = this.cellFor(it.id, z.cells.length); z.cells.push(c); this.place(z, c, it); } }
    it.cells.forEach((x, i) => {
      const c = z.cells[i]; if (c.it && c.it.label === x.label && !!c.it.sel === !!x.sel) return;
      // The chord you are on gets a new button, so that the screen reader says its new name.
      if (i === cur && c.b.is_focus) { const n = this.cellFor(it.id, i); this.fillCell(n, x, it.list); n.b.set_can_focus(true); z.grid.remove(c.b); z.cells[i] = n; this.place(z, n, it); n.b.show_all(); this.quiet = this.said && this.mode() !== "reader"; n.b.grab_focus(); this.quiet = false; c.b.destroy(); } else this.fillCell(c, x, it.list);
    });
    this.roll(it.id);
  }
  place(z, c, it) { z.grid.attach(c.b, c.i % it.wrap, Math.floor(c.i / it.wrap), 1, 1); c.b.show_all(); }
  // One chord of the row can be reached with Tab: the one you are on.
  roll(zone) { const z = this.zones[zone]; if (!z) return null; const cur = SS.zoneCur(this.G, zone); if (z.cells[cur]) z.cells[cur].b.set_can_focus(true); z.cells.forEach((c, i) => { if (i !== cur && c.b.get_can_focus() && !c.b.is_focus) c.b.set_can_focus(false); }); return z.cells[cur]; }
  focusCell(zone) { const c = this.roll(zone); if (c) { c.b.grab_focus(); this.roll(zone); } }
  make(it, i) {
    const n = { t: it.t, id: it.id, w: null, f: null };
    if (it.t === "button") { const b = new Gtk.Button({ label: it.label }); b.get_child().set_line_wrap(true); b.get_child().set_xalign(0); b.connect("clicked", () => this.act(SS.view(this.G).items[i].act)); n.w = n.f = b; }
    else if (it.t === "text") n.w = n.f = new Gtk.Label({ wrap: true, xalign: 0, selectable: true, can_focus: true });
    else if (it.t === "check") { const c = new Gtk.CheckButton({ label: it.label, active: !!it.value }); this.name(c, it.label); c.connect("toggled", () => { if (!this.filling) this.act(it.act, c.get_active()); }); n.w = n.f = c; }
    else if (it.t === "choose") {
      const row = new Gtk.Box({ spacing: 8 }), c = new Gtk.ComboBoxText({ hexpand: true }), l = new Gtk.Label({ label: it.label + ":", xalign: 0 }); l.set_mnemonic_widget(c); this.name(c, it.label);
      c.connect("changed", () => { if (!this.filling) this.act(it.act, c.get_active_id()); }); row.pack_start(l, false, false, 0); row.pack_start(c, true, true, 0); n.w = row; n.f = c;
    } else if (it.t === "entry") {
      const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 }), e = new Gtk.Entry({ max_length: it.secret ? 300 : it.long ? 160 : 60, text: it.value || "" }), l = new Gtk.Label({ label: it.label, xalign: 0 }); l.set_mnemonic_widget(e); this.name(e, it.label); if (it.secret) { e.set_visibility(false); e.set_input_purpose(Gtk.InputPurpose.PASSWORD); } e.connect("activate", () => { if (it.submit) this.act(it.submit); else this.win.child_focus(Gtk.DirectionType.TAB_FORWARD); }); row.add(l); row.add(e); n.w = row; n.f = n.entry = e; n.given = it.value || "";
    } else if (it.t === "area") {
      // Tab leaves the box, it does not write a tab. The label is read by the screen reader.
      const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 }), e = new Gtk.TextView({ accepts_tab: false, wrap_mode: Gtk.WrapMode.WORD_CHAR, left_margin: 8, right_margin: 8, top_margin: 8, bottom_margin: 8 }), l = new Gtk.Label({ label: it.label, xalign: 0 }), box = new Gtk.ScrolledWindow({ min_content_height: it.small ? 130 : 320, shadow_type: Gtk.ShadowType.IN });
      l.set_mnemonic_widget(e); this.name(e, it.label); e.get_buffer().set_text(it.value || "", -1); e.get_buffer().place_cursor(e.get_buffer().get_start_iter()); box.add(e); row.add(l); row.add(box); n.w = row; n.f = n.area = e; n.given = it.value || "";
    } else if (it.t === "zone") { const g = new Gtk.Grid({ column_spacing: 6, row_spacing: 6, column_homogeneous: true }); this.name(g, it.label); n.w = g; this.zones[it.id] = { grid: g, cells: [] }; }
    else if (it.t === "row") { const g = new Gtk.Grid({ column_spacing: 6, row_spacing: 6 }); this.name(g, it.label); n.w = g; n.row = it.items.map((b, k) => { const x = new Gtk.Button({ label: b.label, can_focus: k === 0 }); x._row = n; x.connect("clicked", () => { x.set_can_focus(true); this.act(b.act, undefined, true); }); this.name(x, b.label); g.attach(x, k % 5, Math.floor(k / 5), 1, 1); return x; }); }
    this.fill(n, it); return n;
  }
  fill(n, it) {
    this.filling = true;
    if (it.t === "button") { if (n.w.get_label() !== it.label) { n.w.set_label(it.label); n.w.get_child().set_line_wrap(true); n.w.get_child().set_xalign(0); } this.name(n.w, it.label, it.desc || (it.key && it.key.length === 1 ? "Key " + it.key.toUpperCase() : null)); const s = n.w.get_style_context(); it.main ? s.add_class("main") : s.remove_class("main"); }
    else if (it.t === "text") { n.w.set_text(it.text); this.name(n.w, it.text); }
    else if (it.t === "check") n.w.set_active(!!it.value);
    else if (it.t === "choose") {
      const o = JSON.stringify(it.options); if (n.o !== o) { n.o = o; n.f.remove_all(); for (const [id, text] of it.options) n.f.append(String(id), text); }
      n.f.set_active_id(String(it.value));
      // Ask for the list's accessible parts now, so a screen reader hears its first entry (Sona's LESSONS.md).
      try { const pa = n.f.get_popup_accessible(), menu = pa && pa.get_widget ? pa.get_widget() : null; if (menu) { menu.get_accessible(); menu.get_children().forEach((c, k) => { c.get_accessible();
        // Without a screen reader, the app voice says each entry of the open list.
        if (!c._heard && it.options[k]) { c._heard = true; c.connect("select", () => { if (this.mode() === "voice" && !this.filling && menu.get_mapped()) this.speak(it.options[k][1], true); }); } }); } } catch (e) { /* older GTK */ }
    } else if (it.t === "entry" && n.turn !== it.turn) { n.turn = it.turn; n.entry.set_text(""); }
    else if (it.t === "entry" && (it.value || "") !== n.given) { n.given = it.value || ""; if (n.entry.get_text() !== n.given) n.entry.set_text(n.given); }
    else if (it.t === "zone") { this.name(n.w, it.label); this.fillZone(this.zones[it.id], it); }
    this.filling = false;
  }
  render() {
    const G = this.G, v = SS.view(G); this.shownPv = G.pv; this.win.set_title(v.title + " - " + SS.NAME);
    const shape = v.id + "|" + v.lines.length + "|" + v.items.map(i => i.t + ":" + (i.t === "button" || i.t === "zone" || i.t === "entry" || i.t === "area" ? "" : i.act || i.label || "")).join(",");
    if (shape === this.shape) { this.title.set_text(v.title); v.lines.forEach((t, i) => { if (this.lines[i].get_text() !== t) { this.lines[i].set_text(t); this.name(this.lines[i], t); } }); v.items.forEach((it, i) => this.fill(this.nodes[i], it)); return; }
    const focused = this.win.get_focus(), had = v.id === this.shownId && focused ? this.nodes.findIndex(n => focused === n.w || focused.is_ancestor(n.w)) : -1; this.shape = shape; this.shownId = v.id; this.zones = {};
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 16 }); this.title = new Gtk.Label({ label: v.title, wrap: true, xalign: 0 }); this.title.get_style_context().add_class("title"); box.add(this.title);
    this.lines = v.lines.map(t => { const l = new Gtk.Label({ label: t, wrap: true, xalign: 0, selectable: true, can_focus: true }); this.name(l, t); box.add(l); return l; });
    this.nodes = v.items.map((it, i) => this.make(it, i)); for (const n of this.nodes) box.add(n.w);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }), view = new Gtk.Viewport(); view.add(box); view.set_focus_vadjustment(scroll.get_vadjustment()); box.set_focus_vadjustment(scroll.get_vadjustment()); scroll.add(view); this.scroll = scroll;
    // Nothing has the focus while the pages change places, so nothing is read that you did not go to.
    this.quiet = true; this.win.set_focus(null); const old = this.holder.get_children(); this.holder.add(scroll); scroll.show_all(); this.holder.set_visible_child(scroll); for (const c of old) c.destroy(); this.win.set_focus(null); this.quiet = false;
    this.name(box, v.title); box.get_accessible().set_role(Atk.Role.PANEL); if (this.pageId !== v.id && this.pageId && !this.said && this.mode() === "voice") { this.speak(v.title, true); this.said = true; } this.pageId = v.id;
    const zone = v.items.find(i => i.t === "zone"), z = zone && this.roll(zone.id);
    const to = had >= 0 && this.nodes[had] ? this.nodes[had].f || (z && z.b) : zone && v.items[0] === zone && z ? z.b : (this.nodes.find(n => n.f) || {}).f;
    if (to && !this.coming) to.grab_focus();
    // GTK selects all of a label's text when it is shown; nobody asked for that.
    const labels = this.lines.concat(this.nodes.filter(n => n.t === "text").map(n => n.w)); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (this.scroll === scroll && !this.closed) for (const l of labels) { try { l.select_region(0, 0); } catch (e) { /* gone */ } } return false; });
  }
  onFocus(w) {
    if (!w) return; const c = w._cell; if (c && !this.filling) { SS.landed(this.G, c.zone, c.i); }
    if (this.quiet) return; let node = w; while (node && !(node instanceof Gtk.ComboBoxText) && node.get_parent && !(node.get_parent() instanceof Gtk.Box) && node.get_parent()) node = node.get_parent(); if (node instanceof Gtk.ComboBoxText) w = node;
    w = w.get_ancestor(Gtk.ComboBoxText) || w;   // in a list, GTK gives the focus to a nameless button inside it
    const acc = w.get_accessible(); let t = acc ? Atk.Object.prototype.get_name.call(acc) || "" : ""; if (w instanceof Gtk.CheckButton) t += w.get_active() ? ", on" : ", off"; if (w instanceof Gtk.ComboBoxText) t += ", " + (w.get_active_text() || ""); if (w instanceof Gtk.Entry) t += ", " + (w.get_text() ? w.get_visibility() ? w.get_text() : "filled in, not shown" : "empty"); if (w instanceof Gtk.TextView) t += ", " + ((w.get_buffer().text || "").split("\n")[0] || "empty");
    if (!t) return; if (this.sounds.cur) this.duck(t); if (this.mode() === "voice") this.speak(t, !this.said);
  }
  // The line that is sung now is marked in the picture.
  markNow() { const sec = this.sounds.cur ? this.sounds.position() : 0; this.now = -1; for (const id of ["lines", "parts"]) { const z = this.zones[id]; if (!z) continue; const i = this.sounds.cur ? SS.nowAt(this.G, id, sec) : -1; if (z.now !== i) { z.now = i; z.cells.forEach((c, k) => { const s = c.b.get_style_context(); k === i ? s.add_class("now") : s.remove_class("now"); }); } this.now = i; } }
  // ---- Keys
  onKey(ev) {
    const [, val] = ev.get_keyval(), [, code] = ev.get_keycode(), state = ev.get_state()[1], name = Gdk.keyval_name(val) || "", ctrl = !!(state & Gdk.ModifierType.CONTROL_MASK), shift = !!(state & Gdk.ModifierType.SHIFT_MASK); if (state & Gdk.ModifierType.MOD1_MASK) return false;
    let k = KEYS[name] || (name.length === 1 ? name.toLowerCase() : /^KP_\d$/.test(name) ? name[3] : null); if (shift && code >= 10 && code <= 18) k = String(code - 9); if (!k) return false;
    k = (ctrl ? "ctrl+" : "") + (shift && k !== "=" ? "shift+" : "") + k; return this.press(k);
  }
  press(k) {
    const w = this.win.get_focus(), cell = w && w._cell; if ((w instanceof Gtk.Entry || w instanceof Gtk.TextView) && !/^(escape|f\d|ctrl\+s)$/.test(k)) return false;
    if (w instanceof Gtk.Label && /^ctrl\+c$/.test(k) && w.get_selection_bounds()[0]) return false;
    if (w && w._row && /^(left|right|home|end)$/.test(k)) { const l = w._row.row, i = l.indexOf(w), n = k === "home" ? 0 : k === "end" ? l.length - 1 : i + (k === "left" ? -1 : 1); if (l[n]) { l[n].set_can_focus(true); l[n].grab_focus(); l[i].set_can_focus(false); } return true; }
    if (!cell && /^(enter|space)$/.test(k)) return false;   // these press the button
    const evs = SS.key(this.G, k, cell ? cell.zone : null, this.values()); if (!evs) return false; this.run(evs); return true;
  }
  quit() { if (this.closed) return; this.closed = true; this.stopAI(); this.finish(false); this.singer.close(); if (this.getting) { this.getting.force_exit(); this.getChiaki("stop"); } if (!this.G.gate) cleanVoices(SS.recs(this.G));
    // A track that is not packed yet is finished first; that takes a second or two.
    this.win.hide(); for (const k of this.keeps) { try { while (!k.job.step()); SS.act(this.G, "track:kept", this.keptTrack(k, k.job)); } catch (e) { logError(e, "track"); } } if (this.beat) GLib.source_remove(this.beat); if (this.ducked) GLib.source_remove(this.ducked); this.sounds.close(); this.speaker.close(); this.persist(); this.win.destroy(); }
}

// A check for tests: makes lyrics, changes them, makes the song, plays and saves it, through the window's own buttons and keys.
async function selfTest(w) {
  const G = w.G, must = (ok, what) => { if (!ok) throw new Error(what); }, pause = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
  const shots = GLib.getenv("BP_SHOTS"), shot = async name => { if (!shots) return; await pause(200); const gw = w.win.get_window(), pb = Gdk.pixbuf_get_from_window(gw, 0, 0, gw.get_width(), gw.get_height()); if (pb) pb.savev(GLib.build_filenamev([shots, name + ".png"]), "png", [], []); };
  const label = () => { const f = w.win.get_focus(); return f ? Atk.Object.prototype.get_name.call(f.get_accessible()) || f.get_label && f.get_label() || "" : "nothing"; }, text = () => SS.song(G).parts.map(p => p.lines.join("|")).join("||");
  const find = re => { const n = w.nodes.find(x => x.t === "button" && re.test(x.w.get_label())); must(n, "button " + re + " on " + w.shownId); return n.w; }, click = re => { const b = find(re); b.grab_focus(); b.clicked(); }, made = async () => { for (let i = 0; i < 1200 && G.making; i++) await pause(50); must(!G.making, "the song is made in time"); };
  must(/^1\. Make lyrics/.test(label()), "starts on the first button: " + label()); await shot("k1-home"); click(/^1\./); must(w.shownId === "make", "make"); w.nodes[1].entry.set_text("Carol"); w.nodes[2].entry.set_text("the old blue truck"); w.nodes[0].f.set_active_id("road"); must(w.nodes[1].entry.get_text() === "Carol", "the boxes stay"); await shot("k2-make"); click(/^Write the lyrics/);
  must(w.shownId === "lyrics" && /Carol/.test(text()) && /the old blue truck/.test(text()), "lyrics with the name: " + text()); must(/^Verse 1\. /.test(label()), "on the first line: " + label()); await shot("k3-lyrics"); const l0 = label(); w.press("down"); must(label() !== l0 && !/^Verse/.test(label()), "down: " + label()); w.press("up"); const t0 = text(); w.press("n"); must(text() !== t0, "other lines"); w.press("ctrl+z"); must(text() === t0, "undone");
  w.press("down"); w.press("enter"); must(w.shownId === "line" && w.win.get_focus() instanceof Gtk.Entry, "the box: " + label()); await shot("k4-line"); const z = w.zones.ideas; if (z) { z.cells[0].b.clicked(); must(w.nodes[0].entry.get_text() === z.cells[0].it.label, "an idea goes in the box"); } w.nodes[0].entry.set_text("We sang along with every song"); click(/^Hear it sung/); await pause(500); if (w.sounds.ok) must(w.sounds.note, "sings one line"); click(/^Keep it/); must(w.shownId === "lyrics" && label() === "We sang along with every song", "kept: " + label());
  click(/^M\. Add the music/); must(w.shownId === "music", "music"); const pickOne = (a, v) => w.nodes[SS.view(G).items.findIndex(x => x.act === a)].f.set_active_id(v), typed = () => w.nodes.find(n => n.id === "genre").entry; typed().set_text("Celtic punk"); click(/^Use this genre/); must(SS.song(G).M.genre === "Celtic punk" && w.nodes[0].f.get_active_id() === "own" && w.spoken.slice(-3).some(t => /^Celtic punk: harp/.test(t)), "a typed genre: " + w.spoken.slice(-2)); await shot("k5-genre"); typed().set_text("slow zydeco"); w.nodes[SS.view(G).items.findIndex(x => /^T\. /.test(x.label || ""))].f.grab_focus(); w.press("l"); w.act("page:music"); must(SS.song(G).M.genre === "slow zydeco" && typed().get_text() === "slow zydeco", "a key keeps the box"); pickOne("m:style", "folk"); must(typed().get_text() === "", "the list empties the box"); pickOne("m:singer", "man"); must(SS.song(G).M.singer === "man" && SS.song(G).M.style === "folk" && !SS.song(G).M.genre, "choices"); await shot("k5-music"); const start = GLib.get_monotonic_time(); let beats = 0; const beat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 20, () => { beats++; return true; }); click(/^P\. Make the song/); must(w.shownId === "making", "making"); await shot("k6-making"); await made(); GLib.source_remove(beat); const secs = (GLib.get_monotonic_time() - start) / 1e6; must(beats > secs * 8, "the window goes on working: " + beats + " in " + secs); must(w.shownId === "song" && G.playing, "the song page: " + w.shownId);
  await pause(900); if (w.sounds.ok) { const p = w.sounds.position(); must(p > 0.3 && p < 3, "it plays: " + p); w.press("."); await pause(700); must(w.sounds.position() > p + 9, "10 seconds on: " + w.sounds.position()); must(w.now >= 0, "marked"); w.act("play"); must(!w.sounds.cur && G.pos > 9, "stops"); w.act("play"); await pause(500); must(w.sounds.position() > 9, "goes on from there: " + w.sounds.position()); w.focusCell("parts"); w.press("down"); w.press("down"); w.press("enter"); await pause(500); must(Math.abs(w.sounds.position() - SST.secOf(G.plan, G.plan.parts[2].at)) < 1.6, "from a part: " + w.sounds.position()); w.sounds.play(G.plan.secs - 1); for (let i = 0; i < 60 && G.playing; i++) await pause(50); must(!G.playing, "the end is noticed"); } await shot("k7-song");
  click(/^S\. Other/); for (const [re, end] of [[/^W\./, "wav"], [/^I\./, "mid"], [/^T\./, "txt"]]) { G.saved = null; click(re); await pause(400); must(G.saved && G.saved.indexOf("." + end) > 0, "saved " + end + ": " + G.saved); } const names = []; { const e = Gio.File.new_for_path(MUSIC_DIR).enumerate_children("standard::name,standard::size", 0, null); let i; while ((i = e.next_file(null))) names.push([i.get_name(), i.get_size()]); } must(names.length === 3 && names.some(x => /\.wav$/.test(x[0]) && x[1] > 1e7), "real files: " + names); await shot("k8-save");
  w.press("escape"); w.press("escape"); must(w.shownId === "home", "home: " + w.shownId); click(/^2\./); const area = w.nodes.find(n => n.area).area; area.get_buffer().set_text("Carol and Josh went down to the sea\nThey sang to the fish and the fish sang to me\n\nSing it again\nUnder the rain\n\nThe boat was too small and the waves were too tall\nBut nobody minded the water at all\n\nSing it again\nUnder the rain", -1); await shot("k9-write"); click(/^Use these words/); must(SS.song(G).parts.map(p => p.t).join() === "verse,chorus,verse,chorus", "finds the chorus"); must(SS.song(G).title === "Sing it again", "its name");
  for (const a of ["all", "mine", "settings", "help"]) { w.act("page:" + a); await shot("k10-" + a); } { const had = G.songs.length, one = JSON.stringify(G.songs[0]), shown = () => w.zones.mine.cells; for (let i = 0; i < 8000; i++) { const s = JSON.parse(one); s.title = "Many " + i; G.songs.push(s); } w.act("page:mine"); w.act("o:double"); must(JSON.parse(readText(SAVE)).songs.length === had + 8001, "thousands of songs are saved"); const t = GLib.get_monotonic_time(); w.press("home"); for (let i = 0; i < 50; i++) w.press("down"); must(shown().length === 50 && G.mine === 50 && / 51 of /.test(label()), "over the edge: " + label()); must(GLib.get_monotonic_time() - t < 6e6, "the long list is quick: " + (GLib.get_monotonic_time() - t) / 1e6); await shot("k10-many"); w.nodes.find(n => n.id === "find").entry.set_text("many 7777"); click(/^Find/); must(/^Many 7777/.test(label()) && shown().length === 1, "found: " + label()); await shot("k10-found"); w.press("escape"); G.songs.splice(had); G.cur = had - 1; w.act("page:mine"); w.act("o:open"); must(JSON.parse(readText(SAVE)).songs.length === had, "few again"); }
  w.act("page:settings"); w.act("set:contrast", true); w.act("set:large", true); await shot("k11-contrast"); w.act("page:music"); click(/^P\. Make/); await pause(30); if (G.making) { click(/^Stop/); must(!G.making && w.shownId === "music", "stopped"); await pause(200); must(!G.ready, "nothing is made"); }
  await voiceTest(w, { must, pause, shot, label, click, made });
  if (GLib.getenv("BP_AI_URL")) await aiTest(w, { must, pause, shot, label, text, click });
  must(JSON.parse(readText(SAVE)).songs.length === (GLib.getenv("BP_AI_URL") ? 5 : 2), "saved songs"); await peopleTest(w, { must, pause, shot, label, click }); must(w.spoken.some(t => /^Verse 1/.test(t)), "the voice says the lines");
  print("SELFTEST OK 2 songs, made in " + secs.toFixed(1) + " seconds, " + w.spoken.length + " lines spoken"); w.quit();
}
// My tracks, saved progress and signing in, with the real files.
async function peopleTest(w, { must, pause, shot, label, click }) {
  const G = w.G, box = id => w.nodes.find(n => n.id === id).entry, said = re => w.spoken.slice(-6).some(t => re.test(t)), until = async (f, what) => { for (let i = 0; i < 400 && !f(); i++) await pause(25); must(f(), what + ": " + w.shownId + ", " + w.spoken.slice(-3)); }, files = dir => { const l = []; try { const e = Gio.File.new_for_path(dir).enumerate_children("standard::name", 0, null); let i; while ((i = e.next_file(null))) l.push(i.get_name()); } catch (e) { /* none */ } return l; };
  await until(() => !w.keeps.length, "all songs are kept"); const n = G.songs.length, m = G.tracks.length, Q = "Tr0mmel!", home = TRACKS; must(m >= 1 && files(TRACKS).length === m && G.tracks.every(t => t.size > 1e5), "finished songs are kept: " + m + ", " + files(TRACKS)); w.act("page:home"); click(/^K\. My tracks/); must(w.shownId === "tracks" && w.zones.tracks.cells.length === m, "the tracks: " + label()); w.press("home"); must(G.track === 0, "the first"); await shot("k40-tracks"); w.press("enter"); await until(() => G.playing && (w.sounds.cur || !w.sounds.ok), "a track plays"); await pause(700); if (w.sounds.ok) must(w.sounds.position() > 0.2, "and goes on"); w.press("enter"); must(!w.sounds.cur, "and stops");
  for (const [re, want] of [[/^D\. /, /\.wav/], [/^F\. /, /\.flac/]].concat(m > 1 ? [[/^A\. /, new RegExp("^Saved all " + m + " tracks")]] : [])) { G.saved = null; click(re); await until(() => G.saved, "saved"); must(want.test(G.saved), G.saved); } must(files(MUSIC_DIR).filter(f => /\.flac$/.test(f)).length === (m > 1 ? m + 1 : 1), "the files are there: " + files(MUSIC_DIR)); click(/^L\. Open/); must(w.shownId === "lyrics", "its song"); w.act("play"); must(!G.making && G.opening, "not made again"); const t1 = GLib.get_monotonic_time(); await until(() => w.shownId === "song" && G.playing, "the song from its track"); print("SELFTEST a track of " + Math.round(G.plan.secs) + " seconds opened in " + ((GLib.get_monotonic_time() - t1) / 1e6).toFixed(1)); w.act("play"); const n2 = G.songs.length;
  { const l = SS.link(SS.song(G)), k = G.songs.length; w.act("page:links"); await shot("k45-links"); w.nodes.find(n => n.area).area.get_buffer().set_text(l, -1); click(/^Open this/); must(w.shownId === "gift" && G.songs.length === k, "a link to a song that is here: " + w.shownId); await shot("k46-gift"); w.act("link:copy"); must(Gtk.Clipboard.get_default(Gdk.Display.get_default()).wait_for_text() === l, "the link is on the clipboard"); }
  w.press("ctrl+s"); await until(() => said(/^Saved\. /), "progress is saved"); w.act("page:home"); click(/^U\. Make/); box("uname").set_text("Josh"); box("upass").set_text(Q); box("upass2").set_text(Q); await shot("k41-newuser"); click(/^Make my account/); must(w.shownId === "home" && G.person && G.songs.length === n2 && n2 >= n, "an account"); await shot("k42-home"); click(/^U\. My account/); await shot("k43-account"); click(/^Sign out/); must(w.shownId === "signin" && !G.songs.length, "signed out"); await shot("k44-signin"); must(!readText(PEOPLE).includes(Q) && !readText(SAVE).includes(Q) && !w.spoken.some(t => t.includes(Q)), "the password is kept nowhere, and never spoken"); must((Gio.File.new_for_path(PEOPLE).query_info("unix::mode", 0, null).get_attribute_uint32("unix::mode") & 0o777) === 0o600, "only you can read the accounts");
  box("upass").set_text("wrong"); box("upass").grab_focus(); box("upass").activate(); must(G.gate && said(/not the password/) && box("upass").get_text() === "", "a wrong password, and an empty box"); box("upass").set_text(Q); box("upass").activate(); await until(() => !G.gate, "signed in"); must(G.songs.length === n2 && G.tracks.length === m && w.shownId === "home", "everything is there"); w.act("u:out"); click(/^Make a new/); box("uname").set_text("Carol"); click(/^Make my account/); await until(() => !G.gate, "a second account"); const slot = SLOT, hers = TRACKS; must(slot && !G.songs.length && hers !== home, "it is empty"); w.act("w:go"); w.act("page:music"); click(/^P\. Make/); await until(() => !G.making && G.playing, "her song"); w.act("play"); await until(() => !w.keeps.length && G.tracks.length === 1, "her track"); must(files(hers).length === 1 && files(home).length === m, "tracks of her own"); must(JSON.parse(readText(PEOPLE)).list.length === 2, "both accounts are kept");
  const save = SAVE; w.act("page:account"); w.act("u:drop"); w.act("u:drop"); must(G.gate && !GLib.file_test(save, GLib.FileTest.EXISTS) && !GLib.file_test(hers, GLib.FileTest.EXISTS), "her account is gone"); box("upass").set_text(Q); click(/^Sign in/); await until(() => !G.gate, "Josh again"); must(G.songs.length === n2 && files(home).length === m, "nothing of his is gone"); w.act("u:drop"); w.act("u:drop"); must(!G.gate && !G.person && G.songs.length === n2, "no accounts any more");
}
// Your own voice, with a sound file in place of the microphone; and Chiaki, when BP_CHIAKI_URL says where she is.
async function voiceTest(w, { must, pause, shot, label, click, made }) {
  const G = w.G, mic = GLib.build_filenamev([CACHE_DIR, "test-mic.wav"]), said = re => w.spoken.slice(-8).some(t => re.test(t)), pick = (a, v) => { const v0 = SS.view(G), i = v0.items.findIndex(x => x.act === a); must(i >= 0, "choice " + a); w.nodes[i].f.set_active_id(String(v)); };
  // Somebody who talks: the built-in man, on one low note.
  const P0 = SST.compose({ title: "", parts: [{ t: "verse", lines: ["Carol and Josh went down to the sea"] }] }, { style: "pop", singer: "man", seed: 1 }); P0.voc[0].notes.forEach((z, i) => { z.t = i * 0.5; z.d = 0.45; z.n = 45; }); P0.ev = []; P0.secs = 60 / P0.tempo * P0.voc[0].notes.length * 0.5 + 1.5; const b = SST.render(P0).l, x = new Float32Array(b.length + 48000 * 2.6); for (let i = 0; i < x.length; i++) x[i] = (Math.random() - 0.5) * 0.001; for (let i = 0; i < b.length; i++) x[i + 43200] += b[i] * 0.4;
  GLib.setenv("BP_MIC", mic, true); GLib.file_set_contents(mic, SSY.pack(new Float32Array(48000 * 9))); if (!w.mic.start()) { must(!w.sounds.ok, "the microphone starts"); print("SELFTEST no sound here, so the recording is not tested"); return; } w.mic.stop(); w.act("page:music"); pick("m:singer", "meread"); click(/^P\./); must(w.shownId === "read" && said(/First read/), "read first: " + w.shownId); await shot("k20-read"); click(/^R\. Start/); must(w.shownId === "recording", "recording"); await shot("k21-recording"); w.press("escape"); must(!w.taking && !w.mic.pipe && w.shownId === "read", "stopped, and the microphone is off");
  GLib.file_set_contents(mic, SSY.pack(x)); click(/^R\. Start/); for (let i = 0; i < 1800 && G.rec; i++) await pause(50); must(!G.rec && w.shownId === "read" && said(/^All \d+ lines are read/), "all lines are read: " + w.spoken.slice(-3)); must(!w.mic.pipe, "the microphone is off"); const ids = SS.recs(G); must(ids.length >= 5 && ids.every(i => GLib.file_test(voiceFile(i), GLib.FileTest.EXISTS)), "kept: " + ids); must(!GLib.file_test(w.mic.path, GLib.FileTest.EXISTS), "nothing is left of the first file"); await shot("k22-read"); w.act("me:hear"); must(w.sounds.note, "hear a line");
  click(/^P\. Make/); await made(); must(w.shownId === "song" && G.playing && G.plan.lead.filter(Boolean).length >= 6, "your voice sings: " + w.shownId); w.act("play");
  w.act("page:music"); pick("m:singer", "mesing"); click(/^R\. /); must(w.shownId === "sing", "the page to sing"); await shot("k23-sing"); click(/^R\. Start/); await made(); must(w.shownId === "recording" && G.rec.mode === "sing", "recording a song"); for (let i = 0; i < 100 && !(w.sounds.cur && w.sounds.position() > 3); i++) await pause(50); must(w.sounds.cur && w.mic.n > 48000, "the band plays while you sing"); await shot("k24-singing"); click(/^Stop, and keep/); must(!w.mic.pipe && !w.sounds.cur, "both stop"); await pause(100); await made(); const t = SS.song(G).voice.take; must(t && t.at > 0 && t.at < 1.5 && w.shownId === "song" && G.plan.take, "the song with your singing, began at " + (t && t.at)); w.act("play");
  w.act("page:music"); pick("m:shift", 80); must(!SS.isReady(G), "a change is a new sound"); click(/^P\./); await made(); must(Math.abs(G.plan.rec.shift - 0.08) < 1e-9, "later"); w.act("play"); w.act("page:sing"); click(/^Take away/); must(!SS.recs(G).length, "taken away"); w.act("undo"); must(SS.recs(G).length > 1, "and back");
  GLib.file_set_contents(mic, SSY.pack(new Float32Array(48000 * 10))); w.act("page:read"); w.act("me:one"); for (let i = 0; i < 800 && G.rec; i++) await pause(50); must(!G.rec && said(/I did not hear you/), "silence: " + w.spoken.slice(-2)); GLib.unlink(mic);
  w.act("page:music"); pick("m:singer", "chiaki"); click(/^P\./); must(w.shownId === "chiaki", "get Chiaki first: " + w.shownId); await shot("k25-chiaki");
  if (GLib.getenv("BP_CHIAKI_URL")) { click(/^Download/); await pause(300); must(G.plat.chiaki === "getting", "on her way"); w.act("chiaki:stop"); await pause(200); must(!GLib.file_test(CHIAKI + ".new", GLib.FileTest.EXISTS), "nothing is left"); click(/^Download/); for (let i = 0; i < 3000 && G.plat.chiaki === "getting"; i++) await pause(50); must(G.plat.chiaki === "ready" && Singer.ready(), "she is here: " + w.spoken.slice(-2)); w.act("page:music"); const t0 = GLib.get_monotonic_time(); let beats = 0; const beat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 20, () => { beats++; return true; }); click(/^P\./); for (let i = 0; i < 6000 && G.making; i++) await pause(50); GLib.source_remove(beat); const s = (GLib.get_monotonic_time() - t0) / 1e6; must(w.shownId === "song" && G.plan.lead.length === G.plan.voc.length, "Chiaki sings: " + w.spoken.slice(-2)); must(beats > s * 8, "the window goes on working: " + beats + " in " + s); must(!w.singer.proc, "her helper is gone"); print("SELFTEST Chiaki sang " + G.plan.secs.toFixed(0) + " seconds in " + s.toFixed(0)); if (shotsDir()) { GLib.file_set_contents(GLib.build_filenamev([shotsDir(), "chiaki.wav"]), w.sounds.song); } w.act("play"); w.act("page:chiaki"); click(/^Take Chiaki/); must(!GLib.file_test(CHIAKI, GLib.FileTest.EXISTS), "gone"); w.act("page:music"); }
  w.act("page:music"); pick("m:singer", "man");
}
const shotsDir = () => GLib.getenv("BP_SHOTS");
// The AI helper, with a pretend AI on this computer (tests/fake_ai.py).
async function aiTest(w, { must, pause, shot, label, text, click }) {
  const G = w.G, area = () => w.nodes.find(n => n.area).area.get_buffer(), said = re => w.spoken.slice(-6).some(t => re.test(t)), wait = async () => { for (let i = 0; i < 200 && G.asking; i++) await pause(50); must(!G.asking, "an answer in time"); await pause(60); };
  w.act("page:home"); click(/^3\./); must(w.shownId === "ai", "the AI page"); await shot("k12-ai"); area().set_text("Fishing with my grandpa", -1); click(/^Copy the request/); must(w.shownId === "aipaste", "paste page"); await shot("k13-paste"); area().set_text("Hello! Sure.\n\nTitle: Blue Boat\nStyle: folk\n\n[Verse]\nOne little boat upon the bay\nIt rocked and rolled and sailed away\n\n[Chorus]\nBlue boat, blue boat, carry me\nOver the water, over the sea", -1); click(/^Use this song/); must(w.shownId === "lyrics" && SS.song(G).title === "Blue Boat" && SS.song(G).M.style === "folk", "a pasted answer: " + SS.song(G).title);
  w.act("page:aiset"); w.nodes[0].f.set_active_id("claude"); let key = w.nodes.find(n => n.entry).entry; must(!key.get_visibility(), "the key is not shown"); key.set_text("sk-ant-wrong-0123456789"); click(/^Keep this key/); must(w.shownId === "asking", "it checks"); await wait(); must(said(/did not accept the key/), "a wrong key: " + w.spoken.slice(-3)); await shot("k14-set"); must(!GLib.file_test(KEYFILE, GLib.FileTest.EXISTS) && w.shownId === "aiset", "a wrong key is not kept");
  w.nodes.find(n => n.entry).entry.set_text("sk-ant-test-0123456789abcdef"); click(/^Keep this key/); await wait(); must(said(/It works/), "the right key"); must(!/sk-ant/.test(readText(SAVE)), "the key is not in the save file"); const mode = Gio.File.new_for_path(KEYFILE).query_info("unix::mode", 0, null).get_attribute_uint32("unix::mode") & 0o777; must(mode === 0o600, "only you can read the key: " + mode.toString(8)); must(!w.spoken.some(t => /sk-ant/.test(t)), "the key is never spoken");
  w.act("page:ai"); must(area().text === "Fishing with my grandpa", "what I asked is still there"); let beats = 0; const beat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 20, () => { beats++; return true; }); click(/^Write the lyrics/); must(w.shownId === "asking", "asking"); await shot("k15-asking"); await wait(); GLib.source_remove(beat); must(beats > 5, "the window goes on working"); must(w.shownId === "lyrics" && SS.song(G).title === "Fishing with Grandpa" && SS.song(G).M.style === "country" && SS.song(G).parts.map(p => p.t).join() === "verse,chorus,verse,chorus", "a song from the AI: " + text()); must(!/Would you|Here is/.test(text()) && /^Verse 1\. Grandpa woke/.test(label()), "on its first line: " + label());
  click(/^H\. /); area().set_text("a wet cat", -1); click(/^Change the lyrics/); await wait(); must(/big wet cat/.test(text()) && w.shownId === "lyrics", "changed"); w.press("ctrl+z"); must(/old gray cat/.test(text()), "and back"); w.press("enter"); click(/^Ask the AI for lines/); await wait(); must(w.shownId === "line" && label() === "We laughed until the morning light", "lines: " + label()); await shot("k16-lines"); w.press("down"); w.press("enter"); must(w.nodes[0].entry.get_text() === "The stars were singing through the night", "in the box: " + w.nodes[0].entry.get_text()); w.press("escape");
  for (const [t, re] of [["BROKE", /no credit/], ["REFUSE", /did not want/]]) { w.act("page:ai"); area().set_text(t, -1); click(/^Write the lyrics/); await wait(); must(w.shownId === "ai" && said(re), t + ": " + w.spoken.slice(-2)); } area().set_text("SLOW", -1); click(/^Write the lyrics/); await pause(100); const proc = w.ai.proc; w.press("escape"); must(!w.ai && w.shownId === "ai", "stopped"); await pause(200); must(proc.get_if_signaled(), "the helper is gone");
  w.act("page:aiset"); click(/^Forget my key/); must(!GLib.file_test(KEYFILE, GLib.FileTest.EXISTS), "forgotten"); w.nodes[0].f.set_active_id("local"); click(/^Check that it works/); await wait(); must(G.S.aiLocal === "tiny:1b", "the model of Ollama: " + G.S.aiLocal); await shot("k17-local"); w.act("page:ai"); area().set_text("my dog", -1); click(/^Write the lyrics/); await wait(); must(w.shownId === "lyrics" && SS.song(G).title === "Fishing with Grandpa 2", "from Ollama: " + SS.song(G).title);
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; } main = new Win(app);
  if (GLib.getenv("BP_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { selfTest(main).catch(e => { print("SELFTEST FAILED " + e + "\n" + e.stack); main.quit(); }); return false; });
});
app.run([System.programInvocationName].concat(ARGV));
