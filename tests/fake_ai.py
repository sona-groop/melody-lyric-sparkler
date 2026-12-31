# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Lyric Sparkler. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# A pretend AI for the tests, on this computer only: it answers like Claude and like Ollama, and checks what it gets.
#   python3 tests/fake_ai.py PORTFILE
import http.server, json, os, sys, time
KEY = "sk-ant-test-0123456789abcdef"
SONG = "Here is your song!\n\n**Title:** Fishing with Grandpa\n**Style:** country\n**Theme:** family\n\n**[Verse 1]**\nGrandpa woke me in the morning light\nWe packed our lunches and the lines were tight\nThe lake was sleeping like an old gray cat\nHe put a worm inside his fishing hat\n\n[Chorus]\nCast it out, let it go\nThe fish are biting way down low\nCast it out, sing with me\nThere is no better place to be\n\n[Guitar Solo]\n\n[Verse 2]\nThe sun went down behind the maple tree\nHe told a story just for him and me\n\n[Chorus]\nCast it out, let it go\nThe fish are biting way down low\nCast it out, sing with me\nThere is no better place to be\n\nWould you like another verse?"
LINES = "1. We laughed until the morning light\n2. \"The stars were singing through the night\"\n- And every little thing was right"


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, x):
        b = json.dumps(x).encode()
        try: self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        except OSError: pass
    def bad(self, code, kind, text): self.send(code, {"type": "error", "error": {"type": kind, "message": text}})
    def do_GET(self):
        if self.path.startswith("/v1/models"): return self.send(200, {"data": []}) if self.headers.get("x-api-key") == KEY else self.bad(401, "authentication_error", "invalid x-api-key")
        if self.path == "/api/tags" and not self.headers.get("x-api-key"): return self.send(200, {"models": [{"name": "nomic-embed-text"}, {"name": "tiny:1b"}]})
        self.bad(404, "not_found_error", "no")
    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/api/chat":
            if self.headers.get("x-api-key") or q["model"] != "tiny:1b" or q["stream"]: return self.send(400, {"error": "wrong request"})
            return self.send(200, {"message": {"role": "assistant", "content": SONG}, "done_reason": "stop"})
        if self.headers.get("x-api-key") != KEY: return self.bad(401, "authentication_error", "invalid x-api-key")
        text = q["messages"][0]["content"]
        if self.headers.get("anthropic-version") != "2026-10-21" or set(q) - {"model", "max_tokens", "output_config", "system", "messages", "fallbacks"} or ("fallbacks" in q) != (self.headers.get("anthropic-beta") == "server-side-fallback-2026-07-01"): return self.bad(400, "invalid_request_error", "wrong request")
        if "SLOW" in text: time.sleep(20)
        time.sleep(0.4)
        if "BROKE" in text: return self.bad(402, "billing_error", "no credit")
        if "REFUSE" in text: return self.send(200, {"content": [], "stop_reason": "refusal"})
        self.send(200, {"content": [{"type": "thinking", "thinking": ""}, {"type": "text", "text": LINES if "another line" in text else SONG.replace("old gray cat", "big wet cat") if "change this" in text else SONG}], "stop_reason": "end_turn"})


s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); s.daemon_threads = True
with open(sys.argv[1] + ".new", "w") as f: f.write(str(s.server_port))
os.rename(sys.argv[1] + ".new", sys.argv[1]); s.serve_forever()
