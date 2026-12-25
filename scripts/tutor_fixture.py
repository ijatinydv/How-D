"""Short-lived paired service for the isolated Chromium tutor tests."""
import json
import os
import secrets
import sys
from tempfile import TemporaryDirectory
from threading import Thread

from howd.explain.provider import MODEL, Settings
from howd.service import ROOT, Server, Store
from howd.tutor import Tutor


def mock(_, payload):
    assert b"advanced" in payload and b"Draw the mark" in payload
    return json.dumps({"steps":[dict(row=1, change="A mark appears", why="It defines the area.",
                                    practice="Compare the edges.")]})


def compare_mock(_, payload):
    request = json.loads(payload)
    user = json.loads(request["messages"][1]["content"][0]["text"])
    system = request["messages"][0]["content"]
    assert "teach" not in user and "rgb" not in user
    if user["level"] == "beginner":
        assert "landmark" in system.lower() or "plain words" in system.lower()
        return json.dumps({"steps":[dict(row=1, change="A dark mark appears beside the line.",
                                        why="The edge looks fuller.",
                                        practice="Pause and compare the gap.")]})
    assert user["level"] == "advanced"
    assert "spacing" in system.lower() or "alignment" in system.lower()
    return json.dumps({"steps":[dict(row=1, change="The edge gains a closer dark mark.",
                                    why="Spacing changes the visual weight.",
                                    practice="Compare the gap at both ends.")]})


with TemporaryDirectory() as folder, Server(Store(folder), secrets.token_hex(24)) as server:
    flower = sys.argv[2:] == ["flower"] and os.getenv("HOWD_FLOWER_TUTOR") == "1"
    compare = sys.argv[2:] == ["compare"]
    mode = os.getenv("HOWD_COMPARE_LEVELS", "")
    if compare:
        if mode == "live":
            assert os.getenv("HOWD_ALLOW_INFERENCE") == "1"
            settings = Settings.load(ROOT / ".env")
            assert settings.enabled and settings.key
            server.tutor = Tutor(settings, sys.argv[1], 2)
        else:
            assert mode == "mock" and os.getenv("HOWD_ALLOW_INFERENCE") != "1"
            server.tutor = Tutor(Settings(True, "test", MODEL), sys.argv[1], 2, compare_mock)
    elif flower or os.getenv("HOWD_VERIFY_TUTOR") == "1" and os.getenv("HOWD_TEST_COMMONS") == "scan":
        settings = Settings.load(ROOT / ".env")
        assert settings.enabled and settings.key
        server.tutor = Tutor(settings, sys.argv[1], 1)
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
