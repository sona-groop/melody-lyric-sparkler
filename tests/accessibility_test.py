# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Sparkler. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# The listener of accessibility-test.sh. Run it only through that script: it makes the private folders first.
import os, subprocess, sys, time
T, D = os.environ["TEST_DIR"], os.environ["DISPLAY"]
assert D != ":0" and os.environ["XDG_RUNTIME_DIR"].startswith(T) and os.environ["HOME"].startswith(T)
launcher = subprocess.Popen([os.environ["AT_SPI_LAUNCHER"], "--launch-immediately"], stderr=subprocess.DEVNULL); time.sleep(1)
where = subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], capture_output=True, text=True).stdout
print("accessibility bus:", where.strip()); assert T in where, "this is not a private accessibility bus"
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib
Atspi.init(); heard = []; twice = []; bad = []; n = 0
def words(o):
    r = o.get_role_name(); s = o.get_state_set(); t = o.get_name() or ""
    if r == "check box": t += ", " + ("checked" if s.contains(Atspi.StateType.CHECKED) else "not checked")
    # GTK gives the focus to a nameless button inside a list. Linda and Orca then read the list above it, and what is chosen in it.
    if r == "toggle button" and not t:
        p = o.get_parent()
        while p and p.get_role_name() not in ("combo box", "frame"): p = p.get_parent()
        if p and p.get_role_name() == "combo box": return chosen(p)
    return (r, t)
def chosen(p):
    q = Atspi.Accessible.get_selection_iface(p); c = q.get_selected_child(0) if q and q.get_n_selected_children() else None
    return ("combo box", (p.get_name() or "") + ", " + ((c.get_name() if c else "") or ""))
def on(e):
    try:
        if e.type.startswith("object:state-changed:focused") and e.detail1: heard.append(words(e.source))
    except GLib.Error: pass
lis = Atspi.EventListener.new(on); lis.register("object:state-changed:focused")
app = subprocess.Popen(["gjs", "linux/main.js"], stdout=open(T + "/said", "w"), stderr=open(T + "/log", "w"))
loop = GLib.MainContext.default()
def settle(s=0.35):
    end = time.time() + s
    while time.time() < end:
        while loop.pending(): loop.iteration(False)
        time.sleep(0.01)
def x(*a): return subprocess.run(["xdotool", *a], capture_output=True, text=True).stdout.strip()
win = ""
for _ in range(60):
    settle(0.2); win = x("search", "--onlyvisible", "--name", "Melody Sparkler").split("\n")[0]
    if win: break
assert win, "no window: " + open(T + "/log").read()[-500:]
x("windowfocus", win); settle(1.5)
def press(k, s=0.35):   # a busy computer gets up to 4 seconds more to answer
    heard.clear(); x("key", k); settle(s); end = time.time() + 4
    while not heard and k != "Escape" and time.time() < end: settle(0.1)
    if heard: settle(0.05)
    return heard[-1] if heard else None
def must(ok, what):
    global n; n += 1
    if not ok: bad.append(what); print("NOT OK " + what)
def frame():
    d = Atspi.get_desktop(0)
    for i in range(d.get_child_count()):
        a = d.get_child_at_index(i)
        if a and a.get_child_count(): return a.get_child_at_index(0)
def walk(o, out):
    if not o: return out
    s = o.get_state_set()
    if not s.contains(Atspi.StateType.SHOWING) and o.get_role_name() not in ("frame",): pass
    out.append((o.get_role_name(), chosen(o)[1] if o.get_role_name() == "combo box" else o.get_name() or "", s.contains(Atspi.StateType.FOCUSABLE), s.contains(Atspi.StateType.VISIBLE), s.contains(Atspi.StateType.FOCUSED)))
    if o.get_role_name() != "combo box":
        for i in range(o.get_child_count()): walk(o.get_child_at_index(i), out)
    return out
names = lambda: frame().get_name()
h = heard[-1] if heard else None; f = walk(frame(), []); must(any(t[4] and t[1].startswith("1. Make lyrics") for t in f), "starts on the first button")
def tabs(name):   # Tab reaches every place, and every place has a name
    can = [t for t in walk(frame(), []) if t[2] and t[3] and t[0] not in ("frame", "panel", "scroll pane", "viewport")]; seen = []
    for r, t, _a, _b, _c in can: must(t.strip() != "", "%s: a %s has no name" % (name, r))
    for _ in range(len(can) + 3):
        q = press("Tab", 0.09)
        if q: seen.append(q); must(q[1].strip() != "", name + ": Tab comes to a nameless " + q[0])
    missing = {t[1] for t in can if t[0] in ("push button", "button")} - {q[1] for q in seen}; must(len(missing) <= 1, name + ": Tab does not reach " + ", ".join(sorted(missing)))
    for q in seen:
        if q[0] == "combo box": must(", " in q[1] and not q[1].endswith(", "), name + ": a list does not say what is chosen: " + str(q))
    print("  %-34s %d places, %d heard with Tab" % (name, len(can), len(seen)))
# Four parts, which can run at the same time: AT_PART=a, b, c or d. Without it, everything runs in one go.
PART = os.environ.get('AT_PART') or 'abcd'
if 'a' in PART:
    h = press("1", 0.8); must("Make lyrics" in names() and h and h[0] == "combo box" and "Love" in h[1], "the first choice: %s %s" % (names(), h)); tabs("Make lyrics")
    press("Escape", 0.6); press("1", 0.8); press("Tab"); h = press("Tab"); must(h and h[0] == "text" and "thing or place" in h[1], "a box: %s" % (h,)); h = press("Return", 1.2); must("Lyrics" in names() and h and h[1].startswith("Verse 1. "), "Enter writes the lyrics: %s %s" % (names(), h))
    a = press("Down"); must(a and a[1] and not a[1].startswith("Verse"), "Down reads the next line: %s" % (a,)); b = press("Up"); must(b and b[1].startswith("Verse 1. "), "Up reads the first: %s" % (b,)); c = press("n", 0.6); must(c and c[1] != b[1], "N gives another line, and it is heard: %s" % (c,)); tabs("Lyrics")
    press("Escape", 0.6); press("l", 0.8); h = press("Return", 0.8); must("Change this line" in names() and h and h[0] == "text" and h[1] == "The line", "the box of the line: %s %s" % (names(), h)); tabs("Change a line"); press("Escape", 0.6)
    press("Escape", 0.6); press("3", 0.8); h = [t for t in walk(frame(), []) if t[4]]; must("AI helper" in names() and h and h[0][1].startswith("What is the song about"), "the AI page: %s %s" % (names(), h)); tabs("AI helper"); press("Escape", 0.6)
    press("l", 0.8); press("h", 0.8); must("Ask an AI" in names(), names()); tabs("AI, change"); press("Escape", 0.6)
    press("Escape", 0.6)
press("Escape", 0.6); press("2", 0.8); press("Tab"); must("own lyrics" in names(), names()); h = [t for t in walk(frame(), []) if t[4]]; must(h and h[0][1] == "The words", "the big box has a name: %s" % h); x("type", "One two three four"); settle(0.4); h = press("Tab"); must(h and h[1] == "Use these words", "Tab leaves the big box: %s" % (h,)); h = press("Return", 1.0); must(h and "One two three four" in h[1], "my own line: %s" % (h,))
if 'b' in PART:
    h = press("m", 0.8); must("Music" in names() and h and h[0] == "combo box" and "Pop" in h[1], "music: %s" % (h,)); tabs("Music"); press("Escape", 0.6); press("m", 0.8)
    heard.clear(); x("key", "p"); 
    for _ in range(100):
        settle(0.2)
        if "Making" not in names() and "Music" not in names(): break
    must(names().startswith("One two three four"), "the song page: " + names()); must(heard and "Stop" in heard[-1][1], "the focus is on Stop: %s" % heard); heard.clear(); settle(1.5); must(not heard, "nothing jumps while it plays: %s" % heard); press("p", 0.6); tabs("Song")
    for k, t in (("s", "Download"),): press(k, 0.8); must(t in names(), names()); tabs("Download"); press("Escape", 0.6)
else:
    press("m", 0.8)
    heard.clear(); x("key", "p"); 
    for _ in range(100):
        settle(0.2)
        if "Making" not in names() and "Music" not in names(): break
    press("p", 0.6)
press("Escape", 0.6); press("m", 0.8)
if 'b' in PART:
    h = press("Tab"); must(h and "any genre" in h[1], "the genre box: %s" % (h,)); x("type", "slow zydeco"); heard.clear(); press("Return", 1.0); must("zydeco" in " ".join(t[1] for t in walk(frame(), []) if t[0] == "combo box"), "a typed genre is chosen"); tabs("Music, a typed genre"); press("Escape", 0.6); press("m", 0.8)
if 'c' in PART:
    for _ in range(3): press("Tab")
    press("End", 0.6)   # who sings: the last one, then up to the voices that are you, and to Chiaki
    for ups, sure, k, page in ((2, "Me: I read it", "r", "Read the lyrics"), (1, "Me: I sing it", "r", "Sing One"), (1, "Chiaki", "p", "Chiaki")):
        for _ in range(ups): x("key", "Up"); settle(0.5)
        h = [t for t in walk(frame(), []) if t[0] == "combo box" and t[1].startswith("Who sings")]; must(h and sure in h[0][1], "who sings: %s" % h); press("Tab"); x("key", "Tab"); settle(0.3); tabs("Music, " + sure); press("Escape", 0.6); press("m", 0.8)
        for _ in range(12):   # to a button first: letters in a list choose something in the list
            h = press("Tab", 0.09)
            if h and h[0] in ("push button", "button"): break
        press(k, 1.0); must(page in names(), "%s: %s" % (sure, names())); tabs(names())
        if page.startswith("Read"): h = press("Tab"); must(all(t[1].strip() for t in walk(frame(), []) if t[0] in ("push button", "button")), "lines have names")
        press("Escape", 0.6); must("Music" in names(), "back at the music: " + names()); press("Escape", 0.6); press("m", 0.8)
        for _ in range(3): press("Tab")
if 'd' in PART:
    press("Escape", 0.6); press("o", 0.8); must("My songs" in names(), names()); tabs("My songs"); press("Escape", 0.6); press("F1", 0.8); must("Help" in names(), names()); tabs("Help"); press("Escape", 0.6)
    press("k", 0.8); must("My tracks" in names(), names()); tabs("My tracks"); press("Escape", 0.6)
    press("n", 0.8); must("Song links" in names(), names()); tabs("Song links"); press("Escape", 0.6)
    h = press("u", 0.8); must("Make an account" in names() and h and h[0] == "text" and h[1] == "Your name", "the name box: %s" % (h,)); tabs("Make an account"); press("Escape", 0.6); press("u", 0.8)
    x("type", "Josh"); h = press("Tab"); must(h and h[0] == "password text" and "Password" in h[1], "the password box: %s" % (h,)); x("type", "drum1"); press("Tab"); x("type", "drum1"); h = press("Tab"); must(h and "hint" in h[1], "the hint box: %s" % (h,)); press("Return", 1.2); must("Melody Sparkler" in names(), "signed in: " + names())
    h = press("u", 0.8); must("My account" in names(), names()); tabs("My account"); press("Escape", 0.6); press("u", 0.8); h = press("Return", 1.2); must("Sign in" in names() and h and h[0] == "combo box" and "Josh" in h[1], "sign in: %s %s" % (names(), h)); tabs("Sign in"); press("Escape", 0.4)
    for _ in range(20):
        h = press("Tab", 0.09)
        if h and h[0] == "password text": break
    x("type", "drum1"); press("Return", 1.5); must("Sign in" not in names(), "in again: " + names())
app.terminate(); log = open(T + "/log").read(); must("JS ERROR" not in log and "CRITICAL" not in log, "errors: " + log[-600:]); launcher.terminate()
print("%d checks, %d not ok" % (n, len(bad))); sys.exit(1 if bad else 0)
