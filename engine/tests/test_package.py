import copy
import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from howd.contracts import Lesson
from howd.package import build, validate


FIXTURE = Path(__file__).resolve().parents[2] / "contracts/examples/minimal.json"


def minimal():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def test_minimal_and_empty_lesson():
    sample = minimal()
    assert Lesson.model_validate(sample).id == "portrait"
    sample["events"] = []
    Lesson.model_validate(sample)


@pytest.mark.parametrize("mutation", ["bad_cell", "duplicate", "dangling", "future", "empty_edit", "bad_path"])
def test_invalid_contract(mutation):
    sample = minimal()
    event = sample["events"][0]
    if mutation == "bad_cell":
        event["cells"] = [3600]
    elif mutation == "duplicate":
        sample["events"].append(copy.deepcopy(event))
    elif mutation == "dangling":
        event["links"] = [{"targetId": "missing", "relation": "possible_context", "evidenceMs": 1000, "origin": "rule"}]
    elif mutation == "future":
        later = copy.deepcopy(event)
        later["id"] = "later"
        later["startMs"] = 14000
        later["endMs"] = 15000
        sample["events"].append(later)
        event["links"] = [{"targetId": "later", "relation": "verified_context", "evidenceMs": 1000, "origin": "author"}]
    elif mutation == "empty_edit":
        event["cells"] = []
    else:
        sample["media"]["src"] = "../escape.mp4"
    with pytest.raises(ValidationError):
        Lesson.model_validate(sample)


def test_control_without_cells():
    sample = minimal()
    sample["events"][0]["kind"] = "control"
    sample["events"][0]["cells"] = []
    Lesson.model_validate(sample)


def test_build_and_failed_rebuild_preserves_catalog(tmp_path, monkeypatch):
    from test_ingest import make_video
    import howd.package as package

    recordings = tmp_path / "recordings"
    configs = tmp_path / "configs"
    lessons = tmp_path / "lessons"
    recordings.mkdir()
    configs.mkdir()
    make_video(recordings / "sample.mp4", duration=2)
    (configs / "sample.json").write_text(json.dumps({
        "category": "art", "canvas": [0, 0, 1, 1], "title": "Sample"
    }), encoding="utf-8")
    manifest = build("sample", recordings=recordings, configs=configs, lessons=lessons)
    lesson = validate(manifest)
    assert lesson.id == "sample"
    assert lesson.media.durationMs == 2000
    catalog = json.loads((lessons / "catalog.json").read_text())
    assert catalog == [{"id": "sample", "title": "Sample",
                        "manifest": manifest.relative_to(lessons).as_posix()}]

    def fail(*args, **kwargs):
        raise RuntimeError("injected failure")
    monkeypatch.setattr(package, "normalize", fail)
    with pytest.raises(RuntimeError, match="injected failure"):
        build("sample", recordings=recordings, configs=configs, lessons=lessons)
    assert json.loads((lessons / "catalog.json").read_text()) == catalog
    assert validate(manifest).id == "sample"
