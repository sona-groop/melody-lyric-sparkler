#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
# Melody Lyric Sparkler: gets the singer Chiaki, and runs her models. Copyright (C) 2026 Carol and Josh (jhdrummer3).
#   singer_helper.py get FOLDER   downloads her there; says PCT n, then READY, or BAD and why
#   singer_helper.py run FOLDER   reads one question on each line (a model and its numbers) and answers it
# She comes from the page of her makers, and the file must be exactly the one this app was tested with.
import base64, hashlib, json, os, platform, shutil, sys, urllib.request, zipfile

URL = "https://huggingface.co/chiakic/chiaki-diffsinger/resolve/v1.8.3/Chiaki.zip"
SHA, SIZE = "2fe632a2b28c7151422da4b1c9d706477717b1d86bbd69615d5c3c33ad6540b3", 451352979
FILES = ["files/acoustic.onnx", "files/dur.onnx", "files/linguistic-dur.onnx", "files/linguistic-pitch.onnx", "files/linguistic-variance.onnx", "files/pitch.onnx", "files/variance.onnx",
         "dsvocoder/chiaki_vocoder_2026.12.2.onnx", "dsvocoder/LICENSE", "dsvocoder/NOTICE.txt", "embeds/chiaki.emb", "terms.txt", "credits.txt"]
# What runs the models, when the computer does not have it: ONNX Runtime (MIT) and NumPy (BSD), from pypi.org.
RUNNER = [{
("cp311", "aarch64"): ("https://files.pythonhosted.org/packages/02/ee/b173a49293b146b54bd057bf8681a015aef764d8f56d999ad8c6e53ab18d/onnxruntime-1.31.1-cp311-cp311-manylinux_2_28_aarch64.whl", "da05378364c44d4407e463982d2bf8d5e4cfea873283757e48beeb41df97b7f3"),
    ("cp311", "x86_64"): ("https://files.pythonhosted.org/packages/b4/1d/0f85ee31a3d93f2243a5cc29252becf858f53ac5cfa6c9c15d9ffe107eea/onnxruntime-1.31.1-cp311-cp311-manylinux_2_28_x86_64.whl", "5752bd508126ae7c49894d3b9d2e83f0c3d487319246d04c444b393308d7ad7f"),
    ("cp312", "aarch64"): ("https://files.pythonhosted.org/packages/ba/e4/1ed1a7a5f4702d899091fa2b976d377995250c307326ec8dc9ae6378aa13/onnxruntime-1.31.1-cp312-cp312-manylinux_2_28_aarch64.whl", "0b9a492176886992e0e875f06bc0367e333f5fff11711a2d642e18b02f3009cc"),
    ("cp312", "x86_64"): ("https://files.pythonhosted.org/packages/eb/27/c6a823bac55b2977bea2027c3ec9393a2c1002cb9a09eb40354563e02730/onnxruntime-1.31.1-cp312-cp312-manylinux_2_28_x86_64.whl", "1f3dea47f2f0e5117c2404cea7d21fd253ae7836a3bf167a501cdfbb2600d536"),
    ("cp313", "aarch64"): ("https://files.pythonhosted.org/packages/e1/e1/633d4994db0620d31f34d9962119bc4ebd0b2ef4c9a030f91c7843fb9672/onnxruntime-1.31.1-cp313-cp313-manylinux_2_28_aarch64.whl", "dcaedc50333876f3829ab966b242147f0e548229e29c36fe44622ecf748c25ee"),
    ("cp313", "x86_64"): ("https://files.pythonhosted.org/packages/fc/0a/c887bcb84a9455b2723825381a77af38611a80f996f804e20fde5f671b63/onnxruntime-1.31.1-cp313-cp313-manylinux_2_28_x86_64.whl", "74a6a52994616c4d18b33db1e13c226333a70a6ba07480a5cab9c2a50dff1430"),
    ("cp314", "aarch64"): ("https://files.pythonhosted.org/packages/06/ef/98f0060d6cf58f9f663268fef65fe729120b8fbe26ef35eaa2c8d9030d33/onnxruntime-1.31.1-cp314-cp314-manylinux_2_28_aarch64.whl", "c878686b75cade1ed59131aa018ab004b1e64368b0d54041912450b9642cf04f"),
    ("cp314", "x86_64"): ("https://files.pythonhosted.org/packages/aa/74/a891a659ccc427469de0d7bdbd5ff770a35f73084ee590ce02456cf61f7f/onnxruntime-1.31.1-cp314-cp314-manylinux_2_28_x86_64.whl", "c20d7f15d84427db070b163f78c2c7146cc93edd6113fa7327671259a24184fe"),
}, {
    ("cp311", "aarch64"): ("https://files.pythonhosted.org/packages/21/bc/e7aa3f6817e40c3f517d407742337cbb8e6fc4b83ce0b55ab780c829243b/numpy-2.4.3-cp311-cp311-manylinux_2_27_aarch64.manylinux_2_28_aarch64.whl", "a016db5c5dba78fa8fe9f5d80d6708f9c42ab087a739803c0ac83a43d686a470"),
    ("cp311", "x86_64"): ("https://files.pythonhosted.org/packages/78/51/9f5d7a41f0b51649ddf2f2320595e15e122a40610b233d51928dd6c92353/numpy-2.4.3-cp311-cp311-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl", "715de7f82e192e8cae5a507a347d97ad17598f8e026152ca97233e3666daaa71"),
    ("cp312", "aarch64"): ("https://files.pythonhosted.org/packages/7b/12/8c9f0c6c95f76aeb20fc4a699c33e9f827fa0d0f857747c73bb7b17af945/numpy-2.4.3-cp312-cp312-manylinux_2_27_aarch64.manylinux_2_28_aarch64.whl", "32e3bef222ad6b052280311d1d60db8e259e4947052c3ae7dd6817451fc8a4c5"),
    ("cp312", "x86_64"): ("https://files.pythonhosted.org/packages/bd/79/cc665495e4d57d0aa6fbcc0aa57aa82671dfc78fbf95fe733ed86d98f52a/numpy-2.4.3-cp312-cp312-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl", "e7dd01a46700b1967487141a66ac1a3cf0dd8ebf1f08db37d46389401512ca97"),
    ("cp313", "aarch64"): ("https://files.pythonhosted.org/packages/bf/ec/7971c4e98d86c564750393fab8d7d83d0a9432a9d78bb8a163a6dc59967a/numpy-2.4.3-cp313-cp313-manylinux_2_27_aarch64.manylinux_2_28_aarch64.whl", "decb0eb8a53c3b009b0962378065589685d66b23467ef5dac16cbe818afde27f"),
    ("cp313", "x86_64"): ("https://files.pythonhosted.org/packages/7e/eb/7daecbea84ec935b7fc732e18f532073064a3816f0932a40a17f3349185f/numpy-2.4.3-cp313-cp313-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl", "d5f51900414fc9204a0e0da158ba2ac52b75656e7dce7e77fb9f84bfa343b4cc"),
    ("cp314", "aarch64"): ("https://files.pythonhosted.org/packages/aa/b8/612ce010c0728b1c363fa4ea3aa4c22fe1c5da1de008486f8c2f5cb92fae/numpy-2.4.3-cp314-cp314-manylinux_2_27_aarch64.manylinux_2_28_aarch64.whl", "54f29b877279d51e210e0c80709ee14ccbbad647810e8f3d375561c45ef613dd"),
    ("cp314", "x86_64"): ("https://files.pythonhosted.org/packages/a9/7e/4f120ecc54ba26ddf3dc348eeb9eb063f421de65c05fc961941798feea18/numpy-2.4.3-cp314-cp314-manylinux_2_27_x86_64.manylinux_2_28_x86_64.whl", "679f2a834bae9020f81534671c56fd0cc76dd7e5182f57131478e23d0dc59e24"),
}]


def say(*words):
    print(*words, flush=True)


def fetch(url, sha, path, tell=None):
    h, have = hashlib.sha256(), 0
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "MelodyLyricSparkler"}), timeout=60) as r, open(path, "wb") as f:
        while True:
            b = r.read(1 << 18)
            if not b:
                break
            f.write(b); h.update(b); have += len(b)
            if tell:
                tell(have)
    if h.hexdigest() != sha:
        raise ValueError("sum")


def runner(folder):
    """Makes "import onnxruntime" work: from the system, or from the folder."""
    own = os.path.join(folder, "runner")
    if os.path.isdir(own):
        sys.path.insert(0, own)
    import numpy, onnxruntime
    return numpy, onnxruntime


def get(folder):
    new, last = folder + ".new", [-1]
    shutil.rmtree(new, ignore_errors=True)
    os.makedirs(new, mode=0o700)

    def tell(have):
        n = int(have * 97 / SIZE)
        if n != last[0]:
            last[0] = n; say("PCT", n)
    try:
        if shutil.disk_usage(new).free < 1200 * 1000 * 1000:
            say("BAD room"); return
        try:
            runner(new)
        except Exception:
            tag = ("cp%d%d" % sys.version_info[:2], platform.machine())
            if any(tag not in x for x in RUNNER):
                say("BAD runner"); return
            for x in RUNNER:
                z = os.path.join(new, "wheel.zip"); fetch(x[tag][0], x[tag][1], z)
                with zipfile.ZipFile(z) as f:
                    f.extractall(os.path.join(new, "runner"))
                os.remove(z)
            try:
                runner(new)
            except Exception:
                say("BAD runner"); return
        z = os.path.join(new, "Chiaki.zip"); fetch(os.environ.get("BP_CHIAKI_URL") or URL, SHA, z, tell)
        with zipfile.ZipFile(z) as f:
            names = {n.split("/", 1)[-1]: n for n in f.namelist()}
            for n in FILES:
                to = os.path.join(new, *n.split("/")); os.makedirs(os.path.dirname(to), exist_ok=True)
                with f.open(names[n]) as a, open(to, "wb") as b:
                    shutil.copyfileobj(a, b, 1 << 20)
        os.remove(z)
        shutil.rmtree(folder, ignore_errors=True); os.rename(new, folder); say("READY")
    except ValueError:
        say("BAD sum")
    except OSError as e:
        say("BAD room" if e.errno == 28 else "BAD offline")
    except Exception:
        say("BAD offline")
    finally:
        shutil.rmtree(new, ignore_errors=True)


def run(folder):
    os.nice(5)
    np, ort = runner(folder)
    emb, models, kept = np.fromfile(os.path.join(folder, "embeds", "chiaki.emb"), dtype=np.float32), {}, {}
    opt = ort.SessionOptions(); opt.intra_op_num_threads = max(1, min(4, (os.cpu_count() or 2) // 2)); opt.log_severity_level = 3
    kinds = {"i": np.int64, "f": np.float32, "b": bool}

    def value(v):
        if v[0] == "ref":
            return kept[v[1]]
        if v[0] == "emb":
            return np.tile(emb, (1, v[1], 1))
        a = np.frombuffer(base64.b64decode(v[2]), dtype=np.float32) if isinstance(v[2], str) else np.array(v[2])
        return a.astype(kinds[v[0]]).reshape(v[1])
    for line in sys.stdin:
        try:
            q = json.loads(line); m = q["m"]
            if m not in models:
                models[m] = ort.InferenceSession(os.path.join(folder, *(("dsvocoder", "chiaki_vocoder_2026.12.2.onnx") if m == "vocoder" else ("files", m + ".onnx"))), opt, providers=["CPUExecutionProvider"])
            s, out = models[m], {}
            for i, x in zip(s.get_outputs(), s.run(None, {k: value(v) for k, v in q["f"].items()})):
                if i.name in q["k"]:
                    kept[q["k"][i.name]] = x
                else:
                    out[i.name] = base64.b64encode(x.astype(np.float32).tobytes()).decode()
            say(json.dumps(out))
        except Exception as e:
            print("singer:", repr(e)[:300], file=sys.stderr); say("null")


if __name__ == "__main__":
    {"get": get, "run": run}[sys.argv[1]](sys.argv[2])
