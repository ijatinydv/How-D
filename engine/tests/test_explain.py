import json
from unittest.mock import Mock

import pytest

from howd.explain.provider import Batch, Settings, suggest
from howd.explain.validate import Evidence, validated


def item(n):
    return Evidence(eventId=f"e{n}", beforeMs=n*1000-200, afterMs=n*1000+200)


def answer(n=1, **changes):
    return dict({"eventId": f"e{n}", "action": "Add a pale highlight.",
                 "frameIds": [f"e{n}-a", f"e{n}-b"], "candidateIds": []}, **changes)


@pytest.mark.parametrize("change", [
    {"frameIds": ["e2-a", "e2-b"]}, {"eventId": "bogus"}, {"startMs": 5},
    {"candidateIds": ["e2"]}, {"frameIds": []}, {"action": "unknown"},
    {"action": "  "}, {"frameIds": ["e1-a", "e1-a"]},
])
def test_wrong_evidence_and_future_links(change):
    assert validated([item(1), item(2)], [answer(**change)]) == {}


def test_isolates_failed_rows_and_rejects_duplicates():
    evidence = [item(1), item(2)]
    result = validated(evidence, [answer(), answer(2, candidateIds=["e1"])])
    assert result["e2"].candidateIds == ["e1"]
    assert list(validated(evidence, [answer(), answer(), answer(2)])) == ["e2"]


def batches():
    for n in range(1, 5):
        yield Batch([item(n)], b"jpeg" + bytes([n]))


def test_disabled_by_default_and_key_is_private(tmp_path):
    send = Mock()
    for settings in (Settings(), Settings(key="private-value"), Settings(enabled=True)):
        assert suggest(batches(), settings, tmp_path, send).calls == 0
        assert "private-value" not in repr(settings)
    send.assert_not_called()


def test_cache_and_partial_failure(tmp_path):
    send = Mock(side_effect=[json.dumps([answer()]), "not-json", "[]", "[]"])
    settings = Settings(enabled=True, key="dummy")
    result = suggest(batches(), settings, tmp_path, send)
    assert result.calls == 4 and list(result.labels) == ["e1"]
    assert "dummy" not in "".join(p.read_text() for p in tmp_path.rglob("*.json"))
    cached = suggest(batches(), settings, tmp_path, send, max_calls=0)
    assert cached.calls == 0 and cached.labels == result.labels
    changed = suggest([Batch([item(1)], b"other")], settings, tmp_path, send, max_calls=0)
    assert not changed.labels


def test_timeout_retry_and_budget(tmp_path):
    send = Mock(side_effect=TimeoutError())
    result = suggest(batches(), Settings(enabled=True, key="dummy"), tmp_path, send, max_calls=3)
    assert result.calls == send.call_count == 3 and not result.labels
    assert send.call_args_list[0] == send.call_args_list[1] != send.call_args_list[2]
    with pytest.raises(ValueError):
        suggest([], Settings(), tmp_path, send, max_calls=13)


def test_six_row_limit_enforced_and_no_credential_in_request(tmp_path):
    settings = Settings(enabled=True, key="private-value")
    send = Mock(return_value=json.dumps([answer()]))
    suggest([Batch([item(1)], b"jpeg")], settings, tmp_path, send)
    payload = send.call_args.args[1]
    assert b"private-value" not in payload
    assert b"data:image/jpeg;base64," in payload and b"e1-a" in payload
    with pytest.raises(ValueError):
        suggest([Batch([item(i) for i in range(7)], b"jpeg")], settings, tmp_path, send)
    send.assert_called_once()


def test_hard_failure_does_not_repeat_or_publish(tmp_path):
    from howd.explain.provider import ProviderError
    send = Mock(side_effect=ProviderError("OpenAI HTTP 401"))
    report = suggest(batches(), Settings(enabled=True, key="dummy"), tmp_path, send)
    assert report.calls == 1 and not report.labels
    assert report.notices == ["OpenAI HTTP 401"]
    assert not list(tmp_path.iterdir())


def test_no_opt_in_never_decodes_source(tmp_path):
    def forbidden():
        raise AssertionError("Read without approval")
        yield
    assert suggest(forbidden(), Settings(), tmp_path).calls == 0
