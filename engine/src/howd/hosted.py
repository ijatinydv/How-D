"""Public HTTP entry point for the opt-in guide, served by Gunicorn."""
import json
import os
import re
from http import HTTPStatus

from .explain.provider import MODEL, Settings
from .limits import GuideLimits, client_key
from .tutor import Tutor

MAX_BODY = 1_330_000
LIMITS = {
    "HOWD_GUIDE_IP_HOURLY": (10, 1, 100),
    "HOWD_GUIDE_GLOBAL_DAILY": (300, 1, 10_000),
    "HOWD_GUIDE_CONCURRENCY": (3, 1, 5),
    "HOWD_TRUSTED_PROXY_HOPS": (0, 0, 8),
}


def parse_limit(name):
    default, low, high = LIMITS[name]
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    if not re.fullmatch(r"0|[1-9][0-9]*", raw.strip()):
        raise ValueError("Invalid guide limit configuration")
    value = int(raw)
    if not low <= value <= high:
        raise ValueError("Invalid guide limit configuration")
    return value


def guide_app(tutor, limits, enabled, hops=0):
    def dispatch(env):
        route = env["REQUEST_METHOD"], env["PATH_INFO"]
        if route == ("GET", "/health"):
            model = tutor.settings.model
            return 200, {
                "status": "ok", "guideApi": 3, "teachingRevision": 2, "provider": "openai",
                "model": model if model in (MODEL, "gpt-5.4-mini") else "custom",
                "guidesEnabled": bool(enabled),
                "accessMode": "public" if enabled else "disabled",
            }, ()
        if route != ("POST", "/v2/tutor"):
            return 404, {"error": "Not found"}, ()
        if not enabled:
            return 503, {"error": "disabled"}, ()
        if env.get("CONTENT_TYPE") != "application/json":
            return 415, {"error": "Expected JSON"}, ()
        try:
            size = int(env.get("CONTENT_LENGTH") or 0)
            if not 0 < size <= MAX_BODY:
                return 413, {"error": "Invalid sheet size"}, ()
            body = env["wsgi.input"].read(size)
            if len(body) != size:
                return 400, {"error": "Incomplete sheet"}, ()
            sheet, request = tutor.prepare(body)
        except (ValueError, RecursionError, TypeError):
            return 400, {"error": "Invalid comparison"}, ()
        if not limits.acquire_slot():
            return 503, {"error": "busy"}, (("Retry-After", "5"),)
        try:
            allowed, code, retry = limits.reserve(client_key(env, hops))
            if not allowed:
                return 429, {"error": code}, (("Retry-After", str(retry)),)
            status, result = tutor.infer(sheet, request)
            return status, result, ()
        finally:
            limits.release_slot()

    def app(env, start_response):
        code, result, extra = dispatch(env)
        body = json.dumps(result).encode()
        start_response(f"{code} {HTTPStatus(code).phrase}", [
            ("Content-Type", "application/json"),
            ("Content-Length", str(len(body))),
            ("Cache-Control", "no-store"),
            *extra,
        ])
        return [body]

    return app


def create_app():
    public = os.environ.get("HOWD_PUBLIC_GUIDES") == "1"
    inference = os.environ.get("HOWD_ALLOW_INFERENCE") == "1"
    enabled = public and inference
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    model = os.environ.get("OPENAI_MODEL", "").strip() or MODEL
    ip_hourly = parse_limit("HOWD_GUIDE_IP_HOURLY")
    global_daily = parse_limit("HOWD_GUIDE_GLOBAL_DAILY")
    concurrency = parse_limit("HOWD_GUIDE_CONCURRENCY")
    hops = parse_limit("HOWD_TRUSTED_PROXY_HOPS")
    if enabled and not key:
        raise ValueError("Enable inference, supply OPENAI_API_KEY and set HOWD_PUBLIC_GUIDES=1")
    tutor = Tutor(Settings(enabled, key, model), "", 0)
    limits = GuideLimits(ip_hourly, global_daily, concurrency)
    return guide_app(tutor, limits, enabled, hops)
