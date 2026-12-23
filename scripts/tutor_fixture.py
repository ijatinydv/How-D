"""Short-lived paired service for the isolated Chromium tutor tests."""
import json
import os
import secrets
import sys
from tempfile import TemporaryDirectory
from threading import Thread

from howd.explain.provider import Settings
from howd.qwen import MODEL
from howd.service import ROOT, Server, Store
from howd.tutor import Tutor


def mock(_, payload):
    assert b"advanced" in payload and b"Draw the mark" in payload
    return json.dumps({"steps":[dict(row=1, change="A mark appears", why="It defines the area.",
                                    practice="Compare the edges.")]})

with TemporaryDirectory() as folder, Server(Store(folder), secrets.token_hex(24)) as server:
    flower = sys.argv[2:] == ["flower"] and os.getenv("HOWD_FLOWER_TUTOR") == "1"
    if flower or os.getenv("HOWD_VERIFY_TUTOR") == "1" and os.getenv("HOWD_TEST_COMMONS") == "scan":
        settings = Settings.load(ROOT / ".env")
        assert settings.enabled and settings.key
        server.tutor = Tutor(Settings(True, settings.key, MODEL), sys.argv[1], 1)
    else:
        server.tutor = Tutor(Settings(True, "test", MODEL), sys.argv[1], 1, mock)
    thread = Thread(target=server.serve_forever)
    thread.start()
    try:
        print(server.server_port, flush=True)
        sys.stdin.readline()
    finally:
        server.shutdown()
        thread.join()
