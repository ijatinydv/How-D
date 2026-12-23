"""Single-instance, loopback-only index service. Keep media out of the web export."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
from threading import BoundedSemaphore, Lock

from .full_index import analyze, validate_index, MAX_BYTES, MAX_INDEX, VERSION
from .package import ROOT

CHUNK = 4 * 1024**2
VIDEO = r"([A-Za-z0-9_-]{11})"
UPLOAD = rf"/v1/upload/{VIDEO}/(screen|paper)/([0-9a-f]{{64}})"
INDEX = rf"/v1/index/{VIDEO}"


def atomic(path, data):
    tmp = path.with_suffix(".new")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def encode(data):
    validate_index(data)
    payload = json.dumps(data, separators=(",", ":")).encode()
    if len(payload) > MAX_INDEX:
        raise ValueError("Oversized index")
    return payload


class Store:
    def __init__(self, root, analyze_file=analyze):
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.analyze = analyze_file
        self.lock = Lock()
        self.jobs = {}
        self.worker = ThreadPoolExecutor(max_workers=1)

    def binding(self, video):
        # Video IDs are case sensitive even on Windows.
        return self.root / (video.encode().hex()+".binding")

    def publish(self, video, data):
        payload = encode(data)
        key = "local-" + hashlib.sha256(payload).hexdigest()
        with self.lock:
            atomic(self.root / (key+".json"), payload)
            atomic(self.binding(video), key.encode())

    def upload(self, video, profile, digest, offset, total, body):
        if not 0 < total <= MAX_BYTES:
            raise ValueError("Invalid file size")
        ready = self.root / (digest+".video")
        part = self.root / (digest+".part")
        with self.lock:
            current = ready.stat().st_size if ready.exists() else part.stat().st_size if part.exists() else 0
            if body is None:
                return 200, {"offset": current}
            if current != offset:
                return 409, {"offset": current}
            if current+len(body) > total or (ready.exists() and current != total):
                raise ValueError("Invalid offset or size")
            if not ready.exists():
                with part.open("ab") as stream:
                    stream.write(body)
                current += len(body)
                if current < total:
                    return 202, {"offset": current}
                with part.open("rb") as stream:
                    actual = hashlib.file_digest(stream, "sha256").hexdigest()
                if actual != digest:
                    part.unlink()
                    raise ValueError("SHA-256 mismatch")
                os.replace(part, ready)
            key = f"{VERSION}-{profile}-{digest}"
            atomic(self.binding(video), key.encode())
            if self.jobs.get(key) == "failed":
                del self.jobs[key]
            return 200, {"offset": current}

    def compute(self, key, target):
        _, profile, digest = key.split("-")
        try:
            data = self.analyze(self.root / (digest+".video"), profile)
            atomic(target, encode(data))
        except Exception:
            with self.lock:
                self.jobs[key] = "failed"
        else:
            with self.lock:
                self.jobs.pop(key, None)

    def lookup(self, video):
        with self.lock:
            binding = self.binding(video)
            if not binding.exists():
                return 404, {"status":"unknown"}
            key = binding.read_text()
            target = self.root / (key+".json")
            if target.exists():
                return 200, target.read_bytes()
            if self.jobs.get(key) == "failed":
                return 422, {"status":"failed"}
            if key not in self.jobs:
                if sum(v=="pending" for v in self.jobs.values()) >= 4:
                    return 503, {"status":"busy"}
                self.jobs[key] = "pending"
                self.worker.submit(self.compute, key, target)
            return 202, {"status":"pending"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Avoid logging the viewer's lesson ID.

    def reply(self, code, result):
        body = result if isinstance(result, bytes) else json.dumps(result).encode()
        self.send_response(code)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        origin = self.headers.get("Origin")
        if self.path == "/v1/tutor" and self.command == "POST":
            size = int(self.headers.get("Content-Length", -1))
            if self.headers.get("Transfer-Encoding") or not 0 < size <= 1330000:
                return 413, {"error":"Invalid sheet size"}
            # Consume bounded uploads even for disabled or unpaired clients.
            # Closing with unread bytes can reset the socket before the reply.
            body = self.rfile.read(size)
            if len(body) != size:
                raise ValueError("Interrupted comparison")
            tutor = self.server.tutor
            if tutor is None:
                return 503, {"error":"disabled"}
            if origin != tutor.origin or self.headers.get_content_type() != "application/json":
                return 403, {"error":"Extension not paired"}
            return tutor.ask(body)
        if origin and not re.fullmatch(r"chrome-extension://[a-p]{32}", origin):
            return 403, {"error":"Use the extension or operator client"}
        store = self.server.store
        index = re.fullmatch(INDEX, self.path)
        upload = re.fullmatch(UPLOAD, self.path)
        if index and self.command == "GET":
            return store.lookup(index[1])
        if not hmac.compare_digest(self.headers.get("Authorization","").encode(),
                                   b"Bearer "+self.server.token):
            return 401, {"error":"Operator credentials required"}
        if index and self.command == "DELETE":
            with store.lock:
                store.binding(index[1]).unlink(missing_ok=True)
            return 200, {"status":"withdrawn"}
        if not upload and not index:
            return 404, {}
        body = None
        if self.command == "PUT":
            length = int(self.headers.get("Content-Length",-1))
            if self.headers.get("Transfer-Encoding") or not 0 <= length <= CHUNK:
                return 413, {"error":"Expected at most 4 MiB"}
            body = self.rfile.read(length)
            if len(body) != length:
                raise ValueError("Interrupted request")
        if upload and self.command in ("GET","PUT"):
            return store.upload(*upload.groups(), int(self.headers.get("Upload-Offset",0)),
                                int(self.headers["Upload-Length"]), body)
        if index and body is not None:
            store.publish(index[1], json.loads(body))
            return 200, {"status":"ready"}
        return 404, {}

    def handle_api(self):
        try:
            code, data = self.dispatch()
        except (TypeError, KeyError, ValueError, RecursionError):
            code, data = 400, {"error":"Invalid request, index or content checksum"}
        except OSError:
            code, data = 500, {"error":"Storage unavailable"}
        self.reply(code,data)

    do_POST = do_GET = do_PUT = do_DELETE = handle_api


class Server(ThreadingHTTPServer):
    daemon_threads = False
    tutor = None

    def __init__(self, store, token, port=0):
        if len(token) < 24:
            raise ValueError("Set HOWD_OPERATOR_TOKEN to at least 24 random characters")
        self.store, self.token = store, token.encode()
        self.slots = BoundedSemaphore(6)
        super().__init__(("127.0.0.1",port),Handler)

    def process_request(self, request, address):
        request.settimeout(20)
        self.slots.acquire()
        super().process_request(request,address)

    def process_request_thread(self, *args):
        try:
            super().process_request_thread(*args)
        finally:
            self.slots.release()

    def server_close(self):
        super().server_close()
        self.store.worker.shutdown()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=4175)
    parser.add_argument("--root", type=Path, default=ROOT / ".cache/index-service")
    parser.add_argument("--guide-extension", help="Allow this Chrome extension ID to request cloud guides")
    parser.add_argument("--guide-calls", type=int, default=0)
    args = parser.parse_args()
    token = os.environ.get("HOWD_OPERATOR_TOKEN", "")
    # Tutor-only sessions do not need a persistent upload credential.
    if args.guide_extension and not token:
        token = secrets.token_hex(32)
    with Server(Store(args.root), token, args.port) as server:
        if args.guide_extension:
            from .tutor import Tutor
            from .explain.provider import Settings
            from .qwen import MODEL
            if not re.fullmatch("[a-p]{32}", args.guide_extension) or not 1 <= args.guide_calls <= 100:
                parser.error("Supply a Chrome extension ID and a budget of 1 to 100 calls")
            settings = Settings.load(ROOT / ".env")
            if not settings.enabled or not settings.key:
                parser.error("Set HOWD_ALLOW_INFERENCE=1 and NOVITA_API_KEY for cloud guides")
            server.tutor = Tutor(Settings(True, settings.key, os.getenv("HOWD_VISION_MODEL", MODEL)),
                                 args.guide_extension, args.guide_calls)
        print(f"HOW’D index service http://127.0.0.1:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
