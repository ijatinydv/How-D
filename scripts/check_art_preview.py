"""Exercise the private preview with a known fixture and a real browser."""

import json
import os
from pathlib import Path
import socket
import subprocess
from tempfile import TemporaryDirectory

from try_art import ROOT, prepare, serve_command


def check():
    export = ROOT / "web/out"
    catalog = export / "lessons/catalog.json"
    original = catalog.read_bytes()
    cache = ROOT / ".cache"
    cache.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=cache, prefix="test-preview-") as folder:
        site = prepare(ROOT / "fixtures/recordings/calibration.mp4", Path(folder), export)
        entry, = json.loads((site / "lessons/catalog.json").read_bytes())
        assert entry["id"] == "art" and "youtubeId" not in entry
        assert not (site / "lessons/portrait").exists()
        assert not (site / "art.mp4").exists()
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        server = subprocess.Popen(serve_command(site, port), env={**os.environ, "NO_UPDATE_CHECK": "1"})
        try:
            subprocess.run(["node", "tests/preview-art.mjs", f"http://127.0.0.1:{port}"],
                           cwd=ROOT / "web", check=True, timeout=60)
        finally:
            server.terminate()
            server.wait(timeout=10)
    assert not site.exists()
    assert catalog.read_bytes() == original


if __name__ == "__main__":
    check()
