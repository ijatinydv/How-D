"""Public HTTP entry point for the opt-in guide, served by Gunicorn."""
import hmac
import json
import os
import re
from http import HTTPStatus

from .explain.provider import MODEL, Settings
from .tutor import Tutor

MAX_BODY = 1_330_000


def guide_app(tutor, token):
    if not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", token):
        raise ValueError("Set HOWD_GUIDE_TOKEN to a random URL-safe access code")
    authorization = ("Bearer " + token).encode("ascii")

    def dispatch(env):
        route = env["REQUEST_METHOD"], env["PATH_INFO"]
        if route == ("GET", "/health"):
            model = tutor.settings.model
            return 200, {"status": "ok", "guideApi": 3, "provider": "openai",
                         "model": model if model in (MODEL, "gpt-5.4-mini") else "custom"}
        if route != ("POST", "/v2/tutor"):
            return 404, {"error": "Not found"}
        if not hmac.compare_digest(env.get("HTTP_AUTHORIZATION", "").encode(), authorization):
            return 403, {"error": "Invalid access code"}
        if env.get("CONTENT_TYPE") != "application/json":
            return 415, {"error": "Expected JSON"}
        try:
            size = int(env.get("CONTENT_LENGTH") or 0)
            if not 0 < size <= MAX_BODY:
                return 413, {"error": "Invalid sheet size"}
            body = env["wsgi.input"].read(size)
            if len(body) != size:
                return 400, {"error": "Incomplete sheet"}
            return tutor.ask(body)
        except (ValueError, RecursionError):
            return 400, {"error": "Invalid comparison"}

    def app(env, start_response):
        code, result = dispatch(env)
        body = json.dumps(result).encode()
        start_response(f"{code} {HTTPStatus(code).phrase}", [
            ("Content-Type", "application/json"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "no-store"),
        ])
        return [body]

    return app


def create_app():
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    calls = int(os.environ.get("HOWD_GUIDE_CALLS", "10"))
    if os.environ.get("HOWD_ALLOW_INFERENCE") != "1" or not key or not 1 <= calls <= 100:
        raise ValueError("Enable inference, supply OPENAI_API_KEY and set HOWD_GUIDE_CALLS to 1–100")
    tutor = Tutor(Settings(True, key, os.environ.get("OPENAI_MODEL", "").strip() or MODEL), "", calls)
    return guide_app(tutor, os.environ.get("HOWD_GUIDE_TOKEN", ""))
