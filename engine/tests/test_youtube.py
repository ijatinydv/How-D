import hashlib

import pytest

from howd.package import youtube_mapping


def test_creator_mapping(tmp_path):
    source = tmp_path / "source.mp4"
    source.write_bytes(b"original")
    mapping = {"id": "A_1234-5678", "sourceSha256": hashlib.sha256(b"original").hexdigest()}
    assert youtube_mapping({}, source, []) == {}
    expected = {"youtubeId": mapping["id"]}
    assert youtube_mapping({"youtube": mapping}, source, []) == expected
    with pytest.raises(ValueError):
        youtube_mapping({"youtube": mapping}, source, [expected])
    with pytest.raises(ValueError):
        youtube_mapping({"youtube": dict(mapping, id="short")}, source, [])
    source.write_bytes(b"replacement")
    with pytest.raises(ValueError):
        youtube_mapping({"youtube": mapping}, source, [])
