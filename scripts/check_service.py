"""Run the extension against the real local API without any YouTube requests."""
import os
import secrets
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from howd.service import ROOT, Server, Store
from howd.register import register


def main():
    cache = ROOT / ".cache"
    cache.mkdir(exist_ok=True)
    token = secrets.token_hex(32)
    with TemporaryDirectory(dir=cache) as folder, Server(Store(Path(folder)), token) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            port = server.server_port
            file = ROOT / "fixtures/recordings/portrait.mp4"
            register(port, token, "ServiceId01", file, "screen")
            assert not list(Path(folder).glob("*.json"))
            subprocess.run(["node", "tests/extension.mjs"], cwd=ROOT / "web",
                           env={**os.environ, "HOWD_TEST_PORT": str(port)}, timeout=120, check=True)
            assert server.store.lookup("ServiceId01")[0] == 200
            assert len(list(Path(folder).glob("*.json"))) == 1
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    main()
