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


def test_only_recent_panel_changes_are_candidates():
    from howd.categories.ui import DesignProfile
    profile = DesignProfile([Event(t, t+200, (2,)) for t in (800, 1000, 3000, 5000)])
    rows = profile.describe([Event(5000, 5200, (20,))], 6000)
    controls = {row["id"]: row for row in rows if row["kind"] == "control"}
    assert len(controls) == 4 and all(not c["cells"] for c in controls.values())
    edit = next(row for row in rows if row["kind"] == "edit")
    assert [controls[edge["targetId"]]["startMs"] for edge in edit["links"]] == [1000, 3000]
    assert all(edge["relation"] == "possible_context" for edge in edit["links"])


def test_review_cannot_promote_an_unrelated_control(tmp_path):
    from howd.categories.ui import DesignProfile
    import hashlib
    source = tmp_path / "movie"
    source.write_bytes(b"fixture")
    rows = DesignProfile([Event(500, 700, (1,))]).describe([Event(8000, 8200, (20,))], 9000)
    edits = {r["id"]: {"startMs": r["startMs"], "origin":"author", "label":"Step"} for r in rows}
    edits["e1"]["prerequisites"] = ["p1"]
    with pytest.raises(ValueError, match="candidate"):
        apply_review(rows, source, {"sourceSha256":hashlib.sha256(b"fixture").hexdigest(),"edits":edits})


def test_rounded_corners_reach_the_button_center():
    from howd.categories.ui import DesignProfile
    fill = tuple(row*80+col for row in range(5) for col in range(8))
    events = [Event(30000,30200,fill), Event(38000,38200,(0,320)), Event(38000,38200,(7,327))]
    rows = DesignProfile([]).describe(events, 40000)
    assert rows[-1]["cells"] == list(fill)
    assert len(rows) == 2


def test_button_lesson_excludes_font_change(tmp_path):
    if not (ROOT / "fixtures/recordings/button.mp4").exists():
        pytest.skip("Generate the synthetic recordings first")
    lesson = validate(build("button", lessons=tmp_path))
    center = 32 * 80 + 40
    hits = [e for e in lesson.events if center in e.cells]
    assert {e.startMs for e in hits} == {2000,30000,38000,43000}
    linked = {link.targetId for e in hits for link in e.links if link.relation == "verified_context"}
    settings = [e for e in lesson.events if e.id in linked]
    assert [e.startMs for e in settings] == [36000]
    assert settings[0].kind == "control" and not settings[0].cells
    assert "44" in settings[0].label
    assert all("font" not in e.label.lower() for e in hits + settings)


def test_board_groups_same_row_without_crossing_columns():
    from howd.categories.math_board import BoardProfile
    profile = BoardProfile(blocks=[[0,0,.5,1],[.5,0,.5,1]])
    events = [Event(100,300,(4,6,48)), Event(1000,1200,(80*6+4,80*6+52))]
    records = profile.describe(events, 2000)
    assert len(records) == 4
    assert records[0]["cells"] == [4,6]
    assert [row["links"][0]["targetId"] for row in records[2:]] == ["e1","e2"]
    assert all(row["label"] == "Recorded notation" for row in records)
    assert records[0]["crop"][0] + records[0]["crop"][2] <= .5


def test_board_rejects_overlapping_blocks():
    from howd.categories.math_board import BoardProfile
    with pytest.raises(ValueError):
        BoardProfile(blocks=[[0,0,.6,1],[.5,0,.5,1]])


def test_reviewed_equations_include_only_their_own_rows_and_ink(tmp_path):
    if not (ROOT / "fixtures/recordings/equation.mp4").exists():
        pytest.skip("Generate the synthetic recordings first")
    manifest = build("equation", lessons=tmp_path)
    lesson = validate(manifest)
    by_id = {e.id:e for e in lesson.events}
    for final, times in [(51000,[3000,15000,27000,39000]),(55000,[9000,21000,33000,45000])]:
        current = next(e for e in lesson.events if e.startMs == final)
        assert current.boardRole == "equation"
        for step, timestamp in enumerate(reversed(times)):
            assert len(current.links) == 1
            link = current.links[0]
            assert link.origin == "author" and link.relation == "verified_context"
            current = by_id[link.targetId]
            assert current.startMs == timestamp
            assert current.boardRole == ("operation" if step % 2 == 0 else "equation")
        assert not current.links
    for e in lesson.events:
        assert e.crop and (manifest.parent/e.thumbnail).stat().st_size > 0
        x, _, width, _ = e.crop
        assert x >= .5 or x + width <= .5
