"""Process-local sliding admission limits for hosted guides."""
from collections import deque
from ipaddress import ip_address
from math import ceil
from threading import BoundedSemaphore, Lock
import time

HOUR = 3600
DAY = 86400
SHARED = "shared"
MAX_FORWARDED = 256


def normalize_ip(value):
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text or len(text) > 64:
        return None
    if text.startswith("[") and "]" in text:
        text = text[1:text.index("]")]
    try:
        address = ip_address(text)
    except ValueError:
        return None
    if address.version == 6 and address.ipv4_mapped is not None:
        address = address.ipv4_mapped
    return address.compressed


def client_key(environ, hops=0):
    if hops <= 0:
        return normalize_ip(environ.get("REMOTE_ADDR", "")) or SHARED
    raw = environ.get("HTTP_X_FORWARDED_FOR") or ""
    if not isinstance(raw, str) or not raw.strip() or len(raw) > MAX_FORWARDED:
        return SHARED
    parts = [part.strip() for part in raw.split(",")]
    if len(parts) < hops or any(not part for part in parts):
        return SHARED
    return normalize_ip(parts[-hops]) or SHARED


class GuideLimits:
    def __init__(self, ip_hourly=10, global_daily=300, concurrency=3, clock=time.monotonic):
        self.ip_hourly = ip_hourly
        self.global_daily = global_daily
        self.clock = clock
        self.lock = Lock()
        self.events = deque()
        self.slots = BoundedSemaphore(concurrency)

    def stored(self):
        return len(self.events)

    def acquire_slot(self):
        return self.slots.acquire(blocking=False)

    def release_slot(self):
        self.slots.release()

    def reserve(self, client):
        now = self.clock()
        with self.lock:
            self._prune(now)
            hourly = [stamp for stamp, key in self.events if key == client and stamp > now - HOUR]
            ip_full = len(hourly) >= self.ip_hourly
            global_full = len(self.events) >= self.global_daily
            if ip_full or global_full:
                waits = []
                if ip_full:
                    waits.append(("ip_limit", max(1, ceil(min(hourly) + HOUR - now))))
                if global_full:
                    waits.append(("global_limit", max(1, ceil(self.events[0][0] + DAY - now))))
                code, retry = max(waits, key=lambda item: (item[1], item[0] == "global_limit"))
                return False, code, retry
            self.events.append((now, client))
            return True, None, 0

    def _prune(self, now):
        cutoff = now - DAY
        while self.events and self.events[0][0] <= cutoff:
            self.events.popleft()
