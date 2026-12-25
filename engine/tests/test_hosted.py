import json
from io import BytesIO
from threading import Event, Thread

import pytest

from howd.explain.provider import Settings
from howd.hosted import MAX_BODY, create_app, guide_app
from howd.limits import GuideLimits
from howd.tutor import Tutor
from test_tutor import answer, body


class Clock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now


class Boom:
    def read(self, size=-1):
        raise AssertionError("disabled hosted guides must not read the body")


def tutor_with(send, calls=100):
    return Tutor(Settings(True, "key"), "", calls, send)


def make_app(tutor=None, limits=None, enabled=True, hops=0):
    tutor = tutor or tutor_with(lambda *args: answer(1))
    limits = limits or GuideLimits(clock=Clock())
    return guide_app(tutor, limits, enabled=enabled, hops=hops)


def call(app, path="/v2/tutor", method="POST", data=None, size=None, remote="203.0.113.10",
         forwarded=None, auth=None, content_type="application/json", stream=None):
    payload = body() if data is None else data
    captured = {}
    environ = {
        "REQUEST_METHOD": method,
        "PATH_INFO": path,
        "CONTENT_TYPE": content_type,
        "CONTENT_LENGTH": str(len(payload) if size is None else size),
        "REMOTE_ADDR": remote,
        "wsgi.input": stream if stream is not None else BytesIO(payload),
    }
    if forwarded is not None:
        environ["HTTP_X_FORWARDED_FOR"] = forwarded
    if auth is not None:
        environ["HTTP_AUTHORIZATION"] = auth

    def start(status, headers):
        captured["status"] = int(status.split()[0])
        captured["headers"] = {key.lower(): value for key, value in headers}

    raw = app(environ, start)
    captured["body"] = json.loads(raw[0])
    return captured


def test_hosted_guide_is_code_free_and_keeps_route_isolation():
    calls = []
    app = make_app(tutor_with(lambda *args: calls.append(args) or answer(1)))
    health = call(app, "/health", "GET", data=b"", size=0)
    assert health["status"] == 200
    assert health["body"]["guideApi"] == 3
    assert health["body"]["guidesEnabled"] is True
    assert health["body"]["accessMode"] == "public"
    assert "remaining" not in health["body"]
    assert call(app, "/v1/upload/anything", "PUT")["status"] == 404
    assert call(app, "/v1/tutor")["status"] == 404
    oversized = call(app, size=MAX_BODY + 1)
    assert oversized["status"] == 413
    assert call(app, data=b"{}")["status"] == 400
    assert calls == []
    success = call(app)
    assert success["status"] == 200
    assert success["body"]["steps"][0]["row"] == 1
    assert success["headers"]["cache-control"] == "no-store"
    assert len(calls) == 1
    stale = call(app, auth="Bearer " + "x" * 32)
    assert stale["status"] == 200
    assert len(calls) == 2


def test_disabled_health_stays_up_and_post_does_not_read_or_infer():
    calls = []
    app = make_app(tutor_with(lambda *args: calls.append(args) or answer(1)), enabled=False)
    health = call(app, "/health", "GET", data=b"", size=0)
    assert health["status"] == 200
    assert health["body"]["guidesEnabled"] is False
    assert health["body"]["accessMode"] == "disabled"
    blocked = call(app, stream=Boom(), size=12)
    assert blocked["status"] == 503
    assert blocked["body"] == {"error": "disabled"}
    assert blocked["headers"]["cache-control"] == "no-store"
    assert calls == []


def test_invalid_requests_do_not_consume_quota_or_call_provider():
    calls = []
    limits = GuideLimits(ip_hourly=1, global_daily=5, clock=Clock())
    app = make_app(tutor_with(lambda *args: calls.append(args) or answer(1)), limits)
    assert call(app, data=b"{}", remote="203.0.113.10")["status"] == 400
    bad = json.loads(body())
    bad["rows"] = 7
    assert call(app, data=json.dumps(bad).encode())["status"] == 400
    bad = json.loads(body())
    bad["level"] = "expert"
    assert call(app, data=json.dumps(bad).encode())["status"] == 400
    assert calls == []
    assert call(app)["status"] == 200
    limited = call(app)
    assert limited["status"] == 429
    assert limited["body"] == {"error": "ip_limit"}
    assert limited["headers"]["retry-after"] == "3600"
    assert len(calls) == 1


def test_legacy_lifetime_budget_does_not_stop_a_second_client():
    calls = []
    app = make_app(tutor_with(lambda *args: calls.append(args) or answer(1), calls=10))
    for _ in range(10):
        assert call(app, remote="203.0.113.10")["status"] == 200
    blocked = call(app, remote="203.0.113.10")
    assert blocked["status"] == 429
    assert blocked["body"]["error"] == "ip_limit"
    assert call(app, remote="198.51.100.20")["status"] == 200
    assert len(calls) == 11


def test_busy_and_provider_failures_release_slots_and_charge_attempts():
    started = Event()
    release = Event()
    calls = []

    def send(*args):
        calls.append(args)
        started.set()
        release.wait()
        return answer(1)

    limits = GuideLimits(concurrency=1, clock=Clock())
    app = make_app(tutor_with(send), limits)
    first = {}

    def run():
        first.update(call(app, remote="203.0.113.10"))

    thread = Thread(target=run)
    thread.start()
    assert started.wait(2)
    busy = call(app, remote="198.51.100.20")
    assert busy["status"] == 503
    assert busy["body"] == {"error": "busy"}
    assert busy["headers"]["retry-after"] == "5"
    release.set()
    thread.join()
    assert first["status"] == 200
    assert call(app, remote="198.51.100.20")["status"] == 200

    def boom(*args):
        raise OSError("provider down")

    failing = make_app(tutor_with(boom), GuideLimits(concurrency=1, ip_hourly=2, clock=Clock()))
    failed = call(failing)
    assert failed["status"] == 502
    recovered = call(failing)
    assert recovered["status"] == 502
    limited = call(failing)
    assert limited["status"] == 429
    assert limited["body"]["error"] == "ip_limit"


def test_direct_mode_ignores_forwarded_headers_for_quota():
    limits = GuideLimits(ip_hourly=1, clock=Clock())
    app = make_app(limits=limits, hops=0)
    assert call(app, remote="203.0.113.10", forwarded="198.51.100.20")["status"] == 200
    blocked = call(app, remote="203.0.113.10", forwarded="192.0.2.8")
    assert blocked["status"] == 429
    assert call(app, remote="198.51.100.20", forwarded="203.0.113.10")["status"] == 200


def test_health_exposes_only_known_model_ids():
    for model, expected in (("gpt-6-luna", "gpt-6-luna"), ("private-value", "custom"),
                            ("gpt-5.4-mini", "gpt-5.4-mini")):
        tutor = Tutor(Settings(True, "private-key", model), "", 1)
        app = make_app(tutor)
        health = call(app, "/health", "GET", data=b"", size=0)
        assert health["body"] == {
            "status": "ok", "guideApi": 3, "teachingRevision": 2, "provider": "openai", "model": expected,
            "guidesEnabled": True, "accessMode": "public",
        }
        assert tutor.remaining == 1


def test_factory_defaults_disable_public_guides_without_a_token(monkeypatch):
    monkeypatch.delenv("HOWD_PUBLIC_GUIDES", raising=False)
    monkeypatch.delenv("HOWD_GUIDE_TOKEN", raising=False)
    monkeypatch.delenv("HOWD_GUIDE_CALLS", raising=False)
    monkeypatch.setenv("HOWD_ALLOW_INFERENCE", "0")
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    app = create_app()
    health = call(app, "/health", "GET", data=b"", size=0)
    assert health["body"]["guidesEnabled"] is False
    assert health["body"]["accessMode"] == "disabled"
    assert call(app, stream=Boom())["status"] == 503


def test_factory_enables_public_guides_and_ignores_stale_invite_settings(monkeypatch):
    monkeypatch.setenv("HOWD_PUBLIC_GUIDES", "1")
    monkeypatch.setenv("HOWD_ALLOW_INFERENCE", "1")
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setenv("HOWD_GUIDE_TOKEN", "short")
    monkeypatch.setenv("HOWD_GUIDE_CALLS", "10")
    app = create_app()
    health = call(app, "/health", "GET", data=b"", size=0)
    assert health["body"]["guidesEnabled"] is True
    assert health["body"]["accessMode"] == "public"
    monkeypatch.delenv("OPENAI_API_KEY")
    monkeypatch.setenv("NOVITA_API_KEY", "unused")
    with pytest.raises(ValueError, match="OPENAI_API_KEY"):
        create_app()


@pytest.mark.parametrize("name,value", [
    ("HOWD_GUIDE_IP_HOURLY", "0"),
    ("HOWD_GUIDE_IP_HOURLY", "-1"),
    ("HOWD_GUIDE_IP_HOURLY", "nope"),
    ("HOWD_GUIDE_GLOBAL_DAILY", "0"),
    ("HOWD_GUIDE_GLOBAL_DAILY", "10001"),
    ("HOWD_GUIDE_CONCURRENCY", "0"),
    ("HOWD_GUIDE_CONCURRENCY", "6"),
    ("HOWD_TRUSTED_PROXY_HOPS", "-1"),
    ("HOWD_TRUSTED_PROXY_HOPS", "9"),
])
def test_factory_rejects_malformed_limit_configuration(monkeypatch, name, value):
    monkeypatch.setenv("HOWD_PUBLIC_GUIDES", "1")
    monkeypatch.setenv("HOWD_ALLOW_INFERENCE", "1")
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setenv(name, value)
    with pytest.raises(ValueError, match="guide"):
        create_app()


def test_local_operator_and_paired_budget_remain_intact(tmp_path):
    from threading import Thread as ServeThread
    from howd.service import Server, Store
    from howd.register import request

    token = "x" * 32
    tutor = Tutor(Settings(True, "private-key", "test"), "a" * 32, 1, lambda *args: answer(1))
    with Server(Store(tmp_path), token) as server:
        thread = ServeThread(target=server.serve_forever)
        thread.start()
        try:
            assert request(server.server_port, "", "GET", "/v1/index/ExampleId01")[0] == 404
            assert request(server.server_port, "", "DELETE", "/v1/index/ExampleId01")[0] == 401
            server.tutor = tutor
            origin = {"Origin": tutor.origin, "Content-Type": "application/json"}
            assert request(server.server_port, "", "POST", "/v2/tutor", body(), origin)[0] == 200
            assert request(server.server_port, "", "POST", "/v2/tutor", body(), origin)[0] == 429
        finally:
            server.shutdown()
            thread.join()
