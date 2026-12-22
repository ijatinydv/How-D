import numpy as np

from howd.vision.changes import detect


def test_persistent_dark_and_light_marks_without_cursor_flash():
    white = np.full((20, 20, 3), 255, np.uint8)
    dark = white.copy()
    dark[2:5, 2:5] = 0
    flash = dark.copy()
    flash[10:13, 10:13] = 0
    dark_canvas = np.zeros((20, 20, 3), np.uint8)
    light = dark_canvas.copy()
    light[2:5, 2:5] = 255

    first = list(detect(enumerate_frames([white] * 3 + [dark] * 3 + [flash] + [dark] * 3), cols=4, rows=4))
    second = list(detect(enumerate_frames([dark_canvas] * 3 + [light] * 3), cols=4, rows=4))

    assert len(first) == 1
    assert first[0].cells == (0,)
    assert first[0].start_ms == 600
    assert len(second) == 1
    assert second[0].cells == (0,)


def enumerate_frames(frames):
    return ((i * 200, frame) for i, frame in enumerate(frames))
