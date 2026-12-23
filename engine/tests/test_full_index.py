import cv2
import numpy as np
import pytest

from howd.full_index import analyze, detect_stream, validate_index
from test_ingest import make_video


def test_ink_survives_brief_obstruction_and_jitter():
    base = np.full((270, 480, 3), 245, np.uint8)
    cv2.putText(base, "PAPER", (70, 95), 0, 2, (15, 15, 15), 3)
    shifted = np.roll(base, 3, axis=1)
    hand = shifted.copy()
    hand[120:200, 200:350] = (80, 130, 190)
    ink = shifted.copy()
    ink[150:156, 243:261] = 15
    frames = [base, shifted, hand, hand, hand] + [ink]*6
    events = list(detect_stream(frames, "paper"))
    assert events
    assert all(24 <= c//80 <= 26 and 39 <= c%80 <= 44 for _, _, cells in events for c in cells)


def test_decodes_short_recording_and_rejects_bad_cells(tmp_path):
    source = tmp_path / "input.mp4"
    make_video(source)
    result = analyze(source, "screen")
    assert result["durationMs"] == 2000
    assert result["events"]
    validate_index(result)
    result["events"] = [[0, 100, [3600]]]
    with pytest.raises(ValueError):
        validate_index(result)


def test_continuous_motion_does_not_produce_unbounded_history():
    black = np.zeros((270, 480, 3), np.uint8)
    white = 255-black
    assert list(detect_stream([black, white]*8, "screen")) == []
