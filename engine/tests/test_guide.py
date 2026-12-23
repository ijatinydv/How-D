import json
from pathlib import Path

import pytest

from howd.contracts import Lesson
from howd.guide import Guide


def sample(name, goal):
    root = Path(__file__).resolve().parents[2]
    lessons = root / "web/public/lessons"
    entry = next(row for row in json.loads((lessons/"catalog.json").read_bytes()) if row["id"] == name)
    lesson = Lesson.model_validate_json((lessons/entry["manifest"]).read_bytes())
    box = json.loads((root/"fixtures/annotations"/(name+".json")).read_bytes())[0]["box"]
    return Guide(lesson, goal, box=box)


def test_context_is_ordered_and_scoped():
    result = sample("equation", "Solve for x").offline()
    assert result["ranking"] == ["e10"]
    assert [step["id"] for step in result["steps"]] == ["e1","e3","e5","e8","e10"]
    assert result["steps"][-1]["startMs"] == 50000


def test_design_includes_verified_setting():
    guide = sample("button", "Round the button corners")
    assert guide.matches[0] == "e13"
    assert guide.expand(["e13"]) == ["p2", "e13"]


def test_portrait_filters_other_eye():
    guide = sample("portrait", "white highlight iris")
    assert guide.matches[0] == "e21"
    assert "e22" not in guide.matches
