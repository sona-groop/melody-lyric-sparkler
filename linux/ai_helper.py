#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Lyric Sparkler. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Takes one request for an AI helper to it, and brings the answer back, while the window goes on working.
# The request comes in as JSON on standard input, and { status, text } or { error } goes out. It only talks to Claude
# or to Ollama on this computer. The key is read from its own file, and is only ever sent to Claude.
import json, os, socket, ssl, sys, urllib.error, urllib.request

BASE = {"claude": "https://api.anthropic.com", "local": "http://127.0.0.1:11434"}
LIMIT = 4000000


class Stay(urllib.request.HTTPRedirectHandler):   # the key never goes on to another address
    def redirect_request(self, *a, **k):
        return None


def certificates():
    c = ssl.create_default_context()
    if not c.get_ca_certs():   # a Python that does not know where this system keeps them
        for f in ("/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/cert.pem"):
            if os.path.exists(f):
                c.load_verify_locations(f)
                break
    return c


def ask(q, keyfile):
    to = q["to"]
    base = BASE[to]
    if os.environ.get("BP_SILENT") and os.environ.get("BP_AI_URL"):   # tests only: a pretend AI on this computer
        base = os.environ["BP_AI_URL"]
        assert base.startswith("http://127.0.0.1:")
    head = {"Content-Type": "application/json", "User-Agent": "MelodyLyricSparkler"}
    if to == "claude":
        try:
            with open(keyfile) as f:
                head["x-api-key"] = f.read().strip()
        except OSError:
            return {"error": "nokey"}
        head["anthropic-version"] = "2026-10-21"
        if q.get("beta"):
            head["anthropic-beta"] = q["beta"]
    parts = [Stay(), urllib.request.HTTPSHandler(context=certificates())]
    if base.startswith("http://127.0.0.1:"):
        parts.append(urllib.request.ProxyHandler({}))
    body = json.dumps(q["body"]).encode() if q.get("body") else None
    req = urllib.request.Request(base + q["path"], data=body, headers=head, method=q["method"])
    try:
        with urllib.request.build_opener(*parts).open(req, timeout=q["secs"]) as r:
            return {"status": r.status, "text": r.read(LIMIT).decode("utf-8", "replace")}
    except urllib.error.HTTPError as e:
        return {"status": e.code, "text": e.read(LIMIT).decode("utf-8", "replace")}
    except (socket.timeout, TimeoutError):
        return {"error": "slow"}
    except urllib.error.URLError as e:
        return {"error": "slow" if isinstance(e.reason, (socket.timeout, TimeoutError)) else "offline"}
    except Exception:
        return {"error": "offline"}


if __name__ == "__main__":
    print(json.dumps(ask(json.load(sys.stdin), sys.argv[1])))
