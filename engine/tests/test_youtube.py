import hashlib
import json

import pytest

from howd.package import build, youtube_mapping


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


def test_mapping_published_only_for_matching_build(tmp_path):
    from test_ingest import make_video

    source = tmp_path / "sample.mp4"
    make_video(source, duration=2)
    options = dict(configs=tmp_path, recordings=tmp_path, lessons=tmp_path / "lessons")
    config = tmp_path / "sample.json"
    mapping = {"id": "A_1234-5678", "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest()}
    config.write_text(json.dumps({"category": "art", "youtube": mapping}))
    manifest = build("sample", **options)
    catalog = options["lessons"] / "catalog.json"
    published = catalog.read_bytes()
    entry, = json.loads(published)
    assert entry["youtubeId"] == mapping["id"]
    assert options["lessons"] / entry["manifest"] == manifest
    mapping["sourceSha256"] = "0" * 64
    config.write_text(json.dumps({"category": "art", "youtube": mapping}))
    with pytest.raises(ValueError, match="Recheck"):
        build("sample", **options)
    assert catalog.read_bytes() == published
