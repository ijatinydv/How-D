import base64
import json
from threading import Thread
from unittest.mock import Mock

import pytest

from howd.service import Server, Store
from howd.tutor import PROMPT, Tutor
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
            return request(server.server_port, "", "POST", "/v2/tutor", data,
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
    (b'{"error":{"code":"insufficient_quota","message":"private"}}', "insufficient_quota"),
    (b'{"code":"model_not_found"}', "model_not_found"),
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


def test_standard_provider_payload_stays_exact():
    captured = []
    def send(settings, data):
        captured.append(data)
        return answer(1)
    assert Tutor(Settings(True, "key"), "a"*32, 1, send).ask(body())[0] == 200
    request = json.loads(captured[0])
    user = json.loads(request["messages"][1]["content"][0]["text"])
    assert user == {"goal": "Window bars", "level": "beginner", "rows": 1}
    assert "teach" not in request["messages"][1]["content"][0]["text"]
    assert request["messages"][0] == {"role": "system", "content": PROMPT}
    extra = json.loads(body())
    extra["crop"] = "private"
    with pytest.raises(ValueError):
        Tutor(Settings(True, "key"), "a"*32, 1, send).ask(json.dumps(extra).encode())
    assert len(captured) == 1


@pytest.mark.parametrize("finish,refusal,status", [
    ("stop", None, 200), ("length", None, 502), ("stop", "refusal", 502),
])
def test_openai_vision_contract(monkeypatch, finish, refusal, status):
    connect = Mock()
    connection = connect.return_value
    response = connection.getresponse.return_value
    response.status = 200
    message = {"content": answer(1), "refusal": refusal}
    response.read.return_value = json.dumps({"choices": [{"finish_reason": finish, "message": message}]}).encode()
    monkeypatch.setattr("http.client.HTTPSConnection", connect)
    result = Tutor(Settings(True, "fake-credential"), "", 1).ask(body())
    assert result[0] == status
    connect.assert_called_once_with("api.openai.com", timeout=30)
    method, path, raw, headers = connection.request.call_args.args
    assert (method, path) == ("POST", "/v1/chat/completions")
    assert headers["Authorization"] == "Bearer fake-credential"
    assert b"fake-credential" not in raw
    request = json.loads(raw)
    assert request["model"] == "gpt-6-luna" and request["store"] is False
    assert request["max_completion_tokens"] == 1200
    assert request["reasoning_effort"] == "none"
    assert "temperature" not in request and "max_tokens" not in request
    assert request["messages"][1]["content"][1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
    schema = request["response_format"]["json_schema"]
    assert schema["strict"] and schema["schema"]["additionalProperties"] is False
    connection.close.assert_called_once()
