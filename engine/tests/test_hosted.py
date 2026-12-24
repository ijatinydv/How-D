import json
from io import BytesIO

from howd.explain.provider import Settings
from howd.hosted import MAX_BODY, guide_app
from howd.tutor import Tutor
from test_tutor import answer, body


def test_hosted_guide_boundary_and_budget():
    token = "x" * 32
    calls = []
    tutor = Tutor(Settings(True, "key"), "", 1, lambda *args: calls.append(args) or answer(1))
    app = guide_app(tutor, token)

    def request(path="/v2/tutor", method="POST", auth="Bearer " + token, data=None, size=None):
        data = body() if data is None else data
        statuses = []
        app({
            "REQUEST_METHOD": method, "PATH_INFO": path, "HTTP_AUTHORIZATION": auth,
            "CONTENT_TYPE": "application/json", "CONTENT_LENGTH": str(len(data) if size is None else size),
            "wsgi.input": BytesIO(data),
        }, lambda status, headers: statuses.append(int(status.split()[0])))
        return statuses[0]

    assert request("/health", "GET", "") == 200
    assert request("/v1/upload/anything", "PUT") == 404
    assert request("/v1/tutor") == 404
    assert request(auth="") == 403
    assert request(size=MAX_BODY + 1) == 413
    assert request(data=b"{}") == 400
    assert calls == []
    assert request() == 200
    assert request() == 429
    assert len(calls) == 1


def test_factory_requires_explicit_opt_in_and_token(monkeypatch):
    import pytest
    from howd.hosted import create_app

    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setenv("HOWD_GUIDE_CALLS", "10")
    monkeypatch.setenv("HOWD_ALLOW_INFERENCE", "0")
    monkeypatch.setenv("HOWD_GUIDE_TOKEN", "x" * 32)
    with pytest.raises(ValueError):
        create_app()
    monkeypatch.setenv("HOWD_ALLOW_INFERENCE", "1")
    assert callable(create_app())
    monkeypatch.delenv("OPENAI_API_KEY")
    monkeypatch.setenv("NOVITA_API_KEY", "unused")
    with pytest.raises(ValueError, match="OPENAI_API_KEY"):
        create_app()
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    monkeypatch.setenv("HOWD_GUIDE_TOKEN", "short")
    with pytest.raises(ValueError):
        create_app()


def test_health_exposes_only_known_model_ids():
    for model, expected in (("gpt-6-luna", "gpt-6-luna"), ("private-value", "custom"),
                            ("gpt-5.4-mini", "gpt-5.4-mini")):
        tutor = Tutor(Settings(True, "private-key", model), "", 1)
        app = guide_app(tutor, "x" * 32)
        body = app({"REQUEST_METHOD": "GET", "PATH_INFO": "/health"}, lambda *_: None)
        assert json.loads(body[0]) == {"status": "ok", "guideApi": 3,
                                      "provider": "openai", "model": expected}
        assert tutor.remaining == 1
