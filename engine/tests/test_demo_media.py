"""Check owned demo labels independently of the production change detector."""
import json
from pathlib import Path

import cv2
import numpy as np
import pytest

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"


@pytest.mark.parametrize("name", ["portrait", "button", "equation"])
def test_recorded_demo(name):
    config = json.loads((FIXTURES / f"configs/{name}.json").read_text())
    labels = json.loads((FIXTURES / f"annotations/{name}.json").read_text())
    assert config["synthetic"] is True
    assert len([r for r in labels if r["directMs"]]) >= 3
    assert any(r["target"] == "Blank" and not r["directMs"] for r in labels)
    path = FIXTURES / f"recordings/{name}.mp4"
    if not path.exists():
        pytest.skip("Generate demo media with node scripts/demo_media.cjs")
    cap = cv2.VideoCapture(str(path))
    observed = {r["target"]: [] for r in labels}
    previous = None
    try:
        assert cap.get(cv2.CAP_PROP_FPS) == 30
        assert cap.get(cv2.CAP_PROP_FRAME_COUNT) == 1800
        # Synthetic layers change on whole seconds. Sample midway through each.
        for i in range(1800):
            assert cap.grab()
            if i % 30 != 15:
                continue
            ok, frame = cap.retrieve()
            assert ok and frame.shape == (720, 1280, 3)
            if previous is not None:
                for label in labels:
                    x, y, w, h = (np.array(label["box"]) * [1280, 720, 1280, 720]).astype(int)
                    roi = np.s_[y:y+h, x:x+w]
                    delta = cv2.absdiff(previous[roi], frame[roi])
                    # Ignore isolated compression noise, retaining both large
                    # low-contrast fills and small high-contrast highlights.
                    peak = delta.max(axis=2)
                    if np.count_nonzero(peak > 18) >= 500 or np.count_nonzero(peak > 40) >= 30:
                        observed[label["target"]].append(i // 30 * 1000)
            previous = frame
    finally:
        cap.release()
    for label in labels:
        assert observed[label["target"]] == [s for s, _ in label["directMs"]], label["target"]
