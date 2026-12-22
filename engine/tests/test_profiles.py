import json
from pathlib import Path

import pytest

from howd.categories.art import ArtProfile
from howd.categories.base import apply_review
from howd.package import ROOT, build, validate
from howd.vision.events import Event


def test_broad_fills_are_separate_and_small_highlights_survive():
    events = [Event(200, 400, tuple(range(800))), Event(1200, 1400, (22,)),
              Event(1600, 1800, (51,), global_change=True)]
    fill, mark, global_edit = ArtProfile().describe(events, 2000)
    assert fill["broad"] and global_edit["broad"]
    assert not mark["broad"] and mark["cells"] == [22]
    assert mark["origin"] == "rule" and mark["evidenceMs"] == [1000, 1400]


def test_override_rejects_mismatched_event_and_media(tmp_path):
    events = ArtProfile().describe([Event(1000, 1200, (2,))], 2000)
    source = tmp_path / "source.mp4"
    source.write_bytes(b"abc")
    review = {"sourceSha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
              "edits":{"e1":{"startMs": 900, "origin":"author","label":"Draw the eye"}}}
    with pytest.raises(ValueError, match="event"):
        apply_review(events, source, review)
    review["edits"]["e1"]["startMs"] = 1000
    assert apply_review(events, source, review)[0]["reviewed"]
    assert events[0]["origin"] == "rule"
    source.write_bytes(b"different")
    with pytest.raises(ValueError, match="recording"):
        apply_review(events, source, review)


def test_portrait_review_against_actual_recording(tmp_path):
    if not (ROOT / "fixtures/recordings/portrait.mp4").exists():
        pytest.skip("Run node scripts/demo_media.cjs first")
    path = build("portrait", lessons=tmp_path)
    lesson = validate(path)
    assert len(lesson.events) == 19
    assert all(event.reviewed and len(event.evidenceMs) == 2 for event in lesson.events)
    assert sum(e.origin == "model" for e in lesson.events) == 14
    assert not any(e.startMs in (19000, 27000) for e in lesson.events)
    cells = {y * 80 + x for x in range(32,38) for y in range(19,23)}
    eye = [e for e in lesson.events if cells.intersection(e.cells) and not e.broad]
    assert [e.startMs for e in eye] == [22000,30000,46000,54000]
    assert "outline" in eye[0].label and "highlight" in eye[-1].label
    assert all("hair" not in e.label for e in eye)
    assert sorted(p.name for p in path.parent.iterdir()) == ["lesson.json", "poster.webp", "source.mp4"]
