from threading import Barrier, Event, Thread

from howd.limits import GuideLimits, client_key, normalize_ip


class Clock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now


def env(remote="203.0.113.10", forwarded=None):
    data = {"REMOTE_ADDR": remote}
    if forwarded is not None:
        data["HTTP_X_FORWARDED_FOR"] = forwarded
    return data


def test_tenth_ip_call_is_admitted_and_eleventh_is_rejected():
    limits = GuideLimits(clock=Clock())
    for _ in range(10):
        assert limits.reserve("203.0.113.10") == (True, None, 0)
    ok, code, retry = limits.reserve("203.0.113.10")
    assert (ok, code) == (False, "ip_limit")
    assert retry >= 1


def test_separate_ip_is_still_allowed_after_another_ip_is_limited():
    limits = GuideLimits(clock=Clock())
    for _ in range(10):
        assert limits.reserve("203.0.113.10")[0]
    assert limits.reserve("203.0.113.10")[0] is False
    assert limits.reserve("198.51.100.20") == (True, None, 0)


def test_hourly_window_expires_at_the_boundary():
    clock = Clock()
    limits = GuideLimits(clock=clock)
    for _ in range(10):
        assert limits.reserve("203.0.113.10")[0]
    clock.now = 3599.1
    ok, code, retry = limits.reserve("203.0.113.10")
    assert (ok, code) == (False, "ip_limit")
    assert retry == 1
    clock.now = 3600
    assert limits.reserve("203.0.113.10") == (True, None, 0)


def test_global_daily_limit_applies_across_addresses():
    limits = GuideLimits(ip_hourly=10, global_daily=3, clock=Clock())
    assert limits.reserve("203.0.113.1")[0]
    assert limits.reserve("203.0.113.2")[0]
    assert limits.reserve("203.0.113.3")[0]
    ok, code, retry = limits.reserve("203.0.113.4")
    assert (ok, code) == (False, "global_limit")
    assert retry >= 1


def test_blocked_requests_do_not_extend_lockout():
    clock = Clock()
    limits = GuideLimits(clock=clock)
    for _ in range(10):
        assert limits.reserve("203.0.113.10")[0]
    clock.now = 10
    first = limits.reserve("203.0.113.10")
    clock.now = 20
    second = limits.reserve("203.0.113.10")
    assert first[0] is False and second[0] is False
    assert first[2] == 3590
    assert second[2] == 3580
    clock.now = 3600
    assert limits.reserve("203.0.113.10")[0]


def test_concurrent_contenders_admit_exactly_the_hourly_limit():
    limits = GuideLimits(clock=Clock())
    ready = Barrier(20)
    results = [None] * 20

    def worker(index):
        ready.wait()
        results[index] = limits.reserve("203.0.113.10")[0]

    threads = [Thread(target=worker, args=(i,)) for i in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert results.count(True) == 10
    assert results.count(False) == 10


def test_fourth_active_request_is_rejected_until_a_slot_returns():
    limits = GuideLimits(concurrency=3, clock=Clock())
    start = Barrier(4)
    held = Barrier(5)
    release = Event()
    acquired = [None] * 4

    def worker(index):
        start.wait()
        acquired[index] = limits.acquire_slot()
        held.wait()
        if acquired[index]:
            release.wait()
            limits.release_slot()

    threads = [Thread(target=worker, args=(i,)) for i in range(4)]
    for thread in threads:
        thread.start()
    held.wait()
    assert acquired.count(True) == 3
    assert acquired.count(False) == 1
    release.set()
    for thread in threads:
        thread.join()
    assert limits.acquire_slot() is True
    limits.release_slot()


def test_slot_recovers_after_success_and_exceptions():
    limits = GuideLimits(concurrency=1, clock=Clock())
    assert limits.acquire_slot() is True
    limits.release_slot()
    assert limits.acquire_slot() is True
    try:
        raise RuntimeError("provider failed")
    except RuntimeError:
        limits.release_slot()
    assert limits.acquire_slot() is True
    limits.release_slot()


def test_direct_mode_ignores_forwarding_headers():
    assert client_key(env(forwarded="198.51.100.20"), hops=0) == "203.0.113.10"


def test_trusted_hops_count_from_the_right_and_ignore_untrusted_prefix():
    key = client_key(env(forwarded="1.2.3.4, 198.51.100.20"), hops=1)
    assert key == "198.51.100.20"
    nested = client_key(env(forwarded="1.2.3.4, 198.51.100.20, 192.0.2.8"), hops=2)
    assert nested == "198.51.100.20"


def test_malformed_or_short_forwarding_uses_shared_bucket():
    assert client_key(env(forwarded="not-an-ip"), hops=1) == "shared"
    assert client_key(env(forwarded=""), hops=1) == "shared"
    assert client_key(env(), hops=1) == "shared"
    assert client_key(env(forwarded="198.51.100.20"), hops=2) == "shared"
    long_chain = ",".join(["198.51.100.20"] * 40)
    assert client_key(env(forwarded=long_chain), hops=1) == "shared"


def test_ipv4_mapped_ipv6_and_equivalent_forms_share_a_key():
    assert normalize_ip("::ffff:192.0.2.10") == "192.0.2.10"
    assert normalize_ip("192.0.2.10") == "192.0.2.10"
    assert normalize_ip("2001:db8::1") == normalize_ip("2001:0db8:0000:0000:0000:0000:0000:0001")
    limits = GuideLimits(clock=Clock())
    for _ in range(10):
        assert limits.reserve(normalize_ip("::ffff:203.0.113.10"))[0]
    assert limits.reserve(normalize_ip("203.0.113.10"))[0] is False


def test_rejected_addresses_do_not_grow_stored_state():
    limits = GuideLimits(ip_hourly=1, global_daily=2, clock=Clock())
    assert limits.reserve("203.0.113.1")[0]
    assert limits.reserve("203.0.113.2")[0]
    before = limits.stored()
    for index in range(50):
        assert limits.reserve(f"198.51.100.{index}")[0] is False
    assert limits.stored() == before == 2


def test_both_limits_return_the_longer_wait():
    clock = Clock()
    limits = GuideLimits(ip_hourly=1, global_daily=1, clock=clock)
    assert limits.reserve("203.0.113.10")[0]
    clock.now = 10
    ok, code, retry = limits.reserve("203.0.113.10")
    assert ok is False
    assert code == "global_limit"
    assert retry == 86390
