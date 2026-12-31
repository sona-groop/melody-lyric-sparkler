// SPDX-License-Identifier: AGPL-3.0-or-later
// Melody Lyric Sparkler: what is asked of an AI helper, and how its answer becomes lyrics. This file only makes the text of a
// request and reads the text of an answer. The windows send it, and they keep the key: it never comes in here.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SSA = (function () {
"use strict";
// Who can help. "copy" needs nothing: the person takes the request to any AI, and brings the answer back.
var MODELS = [["claude-opus-5-6", "Claude Opus 5.6, the best writer"], ["claude-sonnet-5-6", "Claude Sonnet 5.6, about half the price"], ["claude-haiku-5-5", "Claude Haiku 5.5, the cheapest"]];
var LOCAL = "llama3.2:3b";   // the one that is offered when Ollama has none yet, about 2 gigabytes
var SHAPES = { short: "verse, chorus, verse, chorus", normal: "verse, chorus, verse, chorus, bridge, chorus", long: "verse, verse, chorus, verse, chorus, bridge, verse, chorus, chorus" };
function rules() {
  return "You write song lyrics for Melody Lyric Sparkler, an app that puts the words to music and lets a computer voice sing them.\n\n" +
    "So that they sing well:\n- Every line has 6 to 12 syllables, and lines that rhyme have about the same length.\n- Lines rhyme in pairs: the first with the second, the third with the fourth.\n- A verse or a chorus has 4 lines, a bridge 2 or 4.\n- The chorus has the same words each time. Write it out in full each time.\n- Use everyday English words. Write numbers as words. No notes for the players, nothing in round brackets, and no section without words.\n- Write new words. Do not use lines from songs that exist.\n\n" +
    "Answer with the song and nothing else, in exactly this form:\nTitle: the name of the song\nStyle: the genre of the song in one to three words, such as pop, country, hip hop, reggae or any other genre\nTheme: the nearest one of " + SSL.THEMES.map(function (t) { return t.id; }).join(", ") + "\n\n[Verse]\nthe lines, one on each line\n\n[Chorus]\nthe lines\n\nThe names for the parts are [Verse], [Before the chorus], [Chorus], [Bridge] and [Ending].";
}
var LINE = "You help someone write a song line by line. The app sings it with a computer voice, so every line has 6 to 12 syllables and uses everyday English words. Write new words, not lines from songs that exist. Answer with the lines only, one on each line, without numbers and without anything else.";
// q: kind new, change or line. Gives { system, user }.
function ask(q) {
  if (q.kind === "line") return { system: LINE, user: "The song so far:\n\n" + q.text + "\n\nI need another line " + (q.adding ? "to come after this one: " : "in place of this one: ") + q.line + "\n" + (q.rhyme ? "It must rhyme with: " + q.rhyme + "\n" : "") + "Give me 6 different lines to choose from." };
  if (q.kind === "change") return { system: rules(), user: "These are the lyrics of my song:\n\nTitle: " + q.text + "\nPlease change this: " + q.wish + "\n\nGive me the whole song again. Leave everything I did not ask about as it is." };
  return { system: rules(), user: "Please write a song. What I want: " + q.idea + "\n\nThe parts, in this order: " + (SHAPES[q.size] || SHAPES.normal) + "." + (q.style && q.style !== "any" ? "\nThe style is " + q.style + "." : "") };
}
// The same request in one piece, to paste into any AI.
function whole(q) { var a = ask(q); return a.system + "\n\n" + a.user + "\n"; }
// What must be sent. The window puts the address of the helper before the path, and adds the key.
function request(to, model, q) {
  var a;
  if (q.kind === "check") return to === "claude" ? { to: to, method: "GET", path: "/v1/models?limit=1000", secs: 30 } : { to: to, method: "GET", path: "/api/tags", secs: 10 };
  if (q.kind === "pull") return { to: to, method: "POST", path: "/api/pull", secs: 7200, body: { model: LOCAL, stream: false } };
  a = ask(q);
  if (to === "local") return { to: to, method: "POST", path: "/api/chat", secs: 900, body: { model: model, stream: false, options: { num_ctx: 8192, num_predict: 4000 }, messages: [{ role: "system", content: a.system }, { role: "user", content: a.user }] } };
  var b = { model: model, max_tokens: 16000, output_config: { effort: q.kind === "line" ? "low" : "medium" }, system: a.system, messages: [{ role: "user", content: a.user }] }, r = { to: to, method: "POST", path: "/v1/messages", secs: 300, body: b };
  // If a safety check stops a song that is fine, the service itself lets another model try.
  if (!/haiku/.test(model)) { b.fallbacks = "default"; r.beta = "server-side-fallback-2026-07-01"; } return r;
}
// r: { status, text } or { error: "offline" | "slow" | "nokey" }. Gives { text } or { bad: what to tell the person }.
function answer(to, r) {
  var j = null, who = to === "local" ? "The AI on this computer" : "Claude", says; r = r || {}; try { j = JSON.parse(r.text); } catch (e) { j = null; }
  if (r.error === "slow") return { bad: who + " took too long. Try again." }; if (r.error === "nokey") return { bad: "There is no Claude key yet. Put it in on the page Set up the AI." };
  if (r.error || !r.status) return { bad: to === "local" ? "Ollama is not running on this computer. Get it from ollama.com, start it, and try again." : "Claude could not be reached. Is the internet on?" };
  says = j && j.error ? String(j.error.message || j.error).replace(/\s+/g, " ").slice(0, 200) : "";
  if (r.status !== 200) {
    if (to === "local") return { bad: r.status === 404 ? "Ollama does not have this model. Open Set up the AI and choose another." : "Ollama had a problem." + (says ? " It said: " + says : "") };
    var type = j && j.error && j.error.type;
    return { bad: r.status === 401 ? "Claude did not accept the key. Put it in again, in the box Your Claude key." : r.status === 402 || type === "billing_error" ? "The Claude account has no credit left. You can add some at platform.claude.com." : r.status === 403 ? "This key may not use this model. Choose another on the page Set up the AI." : r.status === 404 ? "Claude does not know this model. Choose another on the page Set up the AI." : r.status === 429 ? "Claude has had too many requests from this key. Wait a minute and try again." : r.status >= 500 ? "Claude is very busy now. Try again in a minute." : "Claude could not do it." + (says ? " It said: " + says : "") };
  }
  if (!j) return { bad: who + " gave an answer that I cannot read. Try again." }; if (says) return { bad: who + " could not do it. It said: " + says };
  if (to === "local") return j.done_reason === "length" ? { bad: "The answer was too long and was cut off. Try again." } : { text: String((j.message || {}).content || ""), json: j };
  if (j.stop_reason === "refusal") return { bad: "Claude did not want to write this. Say what you want in another way." }; if (j.stop_reason === "max_tokens") return { bad: "The answer was too long and was cut off. Try again." };
  return { text: (Array.isArray(j.content) ? j.content : []).filter(function (b) { return b && b.type === "text"; }).map(function (b) { return b.text; }).join(""), json: j };
}
function plain(s) { return s.replace(/^\s*(?:[>#]+\s*)+/, "").replace(/\*+|__+|`+/g, "").replace(/\s+/g, " ").trim(); }
function up(l) { return l.replace(/^[^A-Za-z]*[a-z]/, function (x) { return x.toUpperCase(); }); }
function strip(text) { return String(text || "").slice(0, 60000).replace(/<think>[\s\S]*?<\/think>/gi, "").split(/\r\n|\r|\n/).map(plain); }
// The answer of any AI, also with stars, a greeting before the song and a question after it.
function song(text) {
  var o = { title: "", style: "", theme: "", parts: [], cut: false }, body = [], skip = false, L = strip(text), named = L.some(function (l) { return SSL.headOf(l); }), begun = !named;
  L.forEach(function (l) {
    var m = /^(title|song title|style|theme)\s*:\s*(.+)$/i.exec(l); if (m && !body.some(Boolean)) { o[m[1].toLowerCase().replace("song ", "")] = m[2].replace(/^["“]+|["”]+$/g, "").trim(); return; }
    if (/^[\[(][^\])]*\b(instrumental|interlude|solo|break|music|fade)\b[^\])]*[\])]$/i.test(l)) { skip = true; return; }
    if (SSL.headOf(l)) { begun = true; skip = false; } if (!begun || skip || /^[-=_\s]+$/.test(l) && l) return; body.push(SSL.headOf(l) ? l : up(l.replace(/^\((.*)\)$/, "$1")));
  });
  // What an AI says after the song is not a part of it.
  for (var i = body.length - 1; i > 0; i--) if (/^(let me know|would you like|want me to|do you want|i hope|hope you|feel free|if you('d| would) like|this song|these lyrics|note:|enjoy)\b/i.test(body[i]) && !body[i - 1]) { body = body.slice(0, i); }
  var r = SSL.read(body.join("\n")); o.parts = r.parts; o.cut = r.cut; var g = SSL.clean(o.style, 40), k = SSG.plain(g), x = k ? SSG.find(g) : { known: false }; o.style = o.genre = "";
  // One of the styles of the app, or any other genre that it knows something about.
  if (x.known) { var same = SST.STYLES.filter(function (s) { return s.id === k.replace(/ /g, "") || SSG.plain(s.name) === k; })[0]; o.style = same ? same.id : x.base; o.genre = same ? "" : g; } o.theme = (SSL.THEMES.filter(function (t) { return t.id === o.theme.toLowerCase().replace(/[^a-z]/g, ""); })[0] || {}).id || ""; return o;
}
function lines(text) { var out = []; strip(text).forEach(function (l) { l = l.replace(/^(?:\d+\s*[.):]|[-•–])\s*/, "").replace(/^["“]+|["”]+$/g, "").trim(); if (!l || /:$/.test(l) || SSL.headOf(l) || l.length > 160 || SSW.split(l).length < 2 || out.indexOf(l) >= 0) return; out.push(l); }); return out.slice(0, 8); }
function models(j) { return (j && Array.isArray(j.models) ? j.models : []).map(function (m) { return String((m && m.name) || ""); }).filter(function (n) { return /^[\w.:\/-]{1,80}$/.test(n) && !/embed/.test(n); }).slice(0, 40); }
return { MODELS: MODELS, LOCAL: LOCAL, ask: ask, whole: whole, request: request, answer: answer, song: song, lines: lines, models: models };
})();
if (typeof module !== "undefined") module.exports = SSA;
