import base64
import json
from threading import Thread
from unittest.mock import Mock

import pytest

from howd.service import Server, Store
from howd.tutor import Tutor
from howd.explain.provider import RejectedRequest, Settings
from howd.register import request


def body(rows=1):
    return json.dumps(dict(goal="Window bars", level="beginner", rows=rows,
                           rgb=base64.b64encode(bytes(384*144*3*rows)).decode())).encode()


def answer(*rows):
    return json.dumps(dict(steps=[dict(row=n, change="A line appears", why="Divide the window",
                                       practice="Check the center") for n in rows]))


def test_pairing_and_budget(tmp_path):
    calls = []
    def send(settings, data):
        calls.append(data)
        return answer(6, 1)
    tutor = Tutor(Settings(True,"private-key","test"), "a"*32, 1, send)
    with Server(Store(tmp_path), "x"*32) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        def ask(origin, data):
            return request(server.server_port, "", "POST", "/v1/tutor", data,
                           {"Origin":origin, "Content-Type":"application/json"})[0]
        try:
            assert ask(tutor.origin, body(6)) == 503
            server.tutor = tutor
            assert ask("chrome-extension://"+"b"*32, body(6)) == 403
            assert ask(tutor.origin, b"{}") == 400
            assert ask(tutor.origin, body(6)) == 200
            assert ask(tutor.origin, body()) == 429
            assert len(calls) == 1 and b"private-key" not in calls[0]
            assert b"data:image/jpeg;base64" in calls[0]
        finally:
            server.shutdown()
            thread.join()


@pytest.mark.parametrize("raw", ["invalid",answer(1,1),answer(2),answer(0)])
def test_reject_untrusted_steps(raw):
    assert Tutor(Settings(True,"key"),"a"*32,1,lambda *_: raw).ask(body()) == (502, {"error":"invalid_guide"})


@pytest.mark.parametrize("failure,expected", [
    (RejectedRequest(401), {"error": "provider_rejected", "status": 401}),
    (TimeoutError("private detail"), {"error": "provider_unavailable"}),
])
def test_diagnose_without_leaking_or_retrying(failure, expected):
    def send(*args):
        raise failure
    tutor = Tutor(Settings(True, "key"), "", 1, send)
    assert tutor.ask(body()) == (502, expected)
    assert tutor.ask(body())[0] == 429


@pytest.mark.parametrize("raw,code", [
    (b'{"error":{"code":"ip_access_denied","message":"private"}}', "ip_access_denied"),
    (b'{"code":"model_access_denied"}', "model_access_denied"),
    (b'{"error":{"code":"private detail"}}', None),
    (b"<html>private detail</html>", None),
])
def test_only_known_denial_codes_leave_server(monkeypatch, raw, code):
    connection = Mock()
    response = connection.getresponse.return_value
    response.status = 403
    response.read.return_value = raw
    monkeypatch.setattr("http.client.HTTPSConnection", lambda *args, **kwargs: connection)
    result = Tutor(Settings(True, "private"), "", 1).ask(body())
    expected = {"error": "provider_rejected", "status": 403}
    if code:
        expected["code"] = code
    assert result == (502, expected)
    response.read.assert_called_once_with(8192)
    connection.request.assert_called_once()


def test_abstain_and_disabled():
    assert Tutor(Settings(),"a"*32,1).ask(body())[0] == 503
    assert Tutor(Settings(True,"key"),"a"*32,1,lambda *_: answer()).ask(body()) == (200,{"steps":[]})
