import json
from pathlib import Path

import pytest

from howd.contracts import Lesson
from howd.guide import Guide
from howd.study import generate
from howd.explain.provider import Settings, MODEL


def sample(name, goal):
    root = Path(__file__).resolve().parents[2]
    lessons = root / "web/public/lessons"
    if not (lessons/"catalog.json").exists():
        pytest.skip("Build the three demo lessons first")
    entry = next((row for row in json.loads((lessons/"catalog.json").read_bytes()) if row["id"] == name), None)
    if entry is None:
        pytest.skip("Build the demo lesson first")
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

@pytest.fixture
def guide():
    def event(i, reviewed=True):
        return dict(id=str(i), startMs=i*1000, endMs=i*1000+200, cells=[i],
                    kind="edit", label=f"Change {i}", origin="author",
                    reviewed=reviewed, evidenceMs=[i*1000], links=[])
    step = event(2)
    step["links"] = [dict(targetId="1", relation="verified_context", origin="author", evidenceMs=1000)]
    lesson = Lesson(version=1, id="test", category="art", canvas=(0.,0.,1.,1.),
                    grid=dict(cols=4,rows=1), events=[event(1), step, event(3,False)],
                    media=dict(src="s.mp4",poster="p.jpg",width=400,height=100,durationMs=3500))
    return Guide(lesson,"Refine shading","advanced",(.5,0,.25,1))


def test_transport_and_context(guide):
    calls = []
    def send(settings, body):
        calls.append(json.loads(body))
        assert b"test-secret" not in body and b"s.mp4" not in body and b"Change 3" not in body
        assert b"advanced" in body and b"Refine shading" in body
        return json.dumps(dict(ranking=["2"], tips={k:dict(why="Reason",practice="Check") for k in "12"}))
    result = generate(guide,Settings(True,"test-secret"),send)
    assert len(calls)==1 and calls[0]["model"]==MODEL
    assert result["mode"]=="ai" and result["reviewRequired"]
    assert [s["id"] for s in result["steps"]]==["1","2"]
    assert result["steps"][1]["endMs"]==3050


@pytest.mark.parametrize("response", ["bad json", '{"ranking":["2"],"tips":{}}',
    '{"ranking":["1"],"tips":{}}','{"ranking":["2","2"],"tips":{}}',
    '{"ranking":["3"],"tips":{}}','{"ranking":[],"tips":{},"startMs":12}'])
def test_reject_bad_answers(guide,response):
    result=generate(guide,Settings(True,"key"),lambda *_:response)
    assert result["mode"]=="offline" and result["ranking"]==["2"]


def test_disabled_and_failed_calls(guide):
    calls=[]
    def fail(*args):
        calls.append(1)
        raise TimeoutError
    for settings in [Settings(),Settings(True,""),Settings(False,"key")]:
        assert generate(guide,settings,fail)["mode"]=="offline"
    assert not calls
    assert generate(guide,Settings(True,"key"),fail)["mode"]=="offline"
    assert len(calls)==1

def test_prerequisite_cannot_be_promoted_to_direct_match(guide):
    tips = {k:dict(why="Example",practice="Try it") for k in "12"}
    def response(keys):
        return generate(guide,Settings(True,"key"),
                        lambda *_:json.dumps(dict(ranking=keys,tips=tips)))
    result=response(["2","1"])
    assert result["mode"]=="ai" and result["ranking"]==["2"]
    assert result["steps"][0]["context"]
    assert response(["2","3"])["mode"]=="offline"
    assert response(["1"])["mode"]=="offline"
