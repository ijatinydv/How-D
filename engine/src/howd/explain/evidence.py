"""Extract bounded before/after pairs from a normalized lesson for review."""
from collections.abc import Iterator
from pathlib import Path

import cv2
import numpy as np

from ..contracts import Lesson
from .provider import Batch
from .validate import Evidence


def batches(video: Path, lesson: Lesson) -> Iterator[Batch]:
    capture = cv2.VideoCapture(str(video))
    if not capture.isOpened():
        raise ValueError("Cannot open normalized lesson")
    rows, evidence = [], []
    try:
        for event in lesson.events:
            if event.reviewed or not event.cells or event.startMs < 200:
                continue
            item = Evidence(eventId=event.id, beforeMs=event.startMs - 200,
                            afterMs=min(event.endMs, lesson.media.durationMs - 34))
            if item.afterMs < event.startMs:
                continue
            x, y, w, h = lesson.canvas
            gx, gy = lesson.grid.cols, lesson.grid.rows
            cols = [c % gx for c in event.cells]
            lines = [c // gx for c in event.cells]
            # Add a margin for context. Never include UI outside the canvas.
            left = x + w * max(0, min(cols)-3) / gx
            right = x + w * min(gx, max(cols)+4) / gx
            top = y + h * max(0, min(lines)-3) / gy
            bottom = y + h * min(gy, max(lines)+4) / gy
            a, b = lesson.media.width, lesson.media.height
            row = np.full((192, 576, 3), 40, dtype=np.uint8)
            for i, ms in enumerate((item.beforeMs, item.afterMs)):
                capture.set(cv2.CAP_PROP_POS_MSEC, ms)
                ok, frame = capture.read()
                if not ok:
                    raise ValueError(f"Missing frame at {ms} ms")
                crop = frame[round(top*b):round(bottom*b), round(left*a):round(right*a)]
                size = min(280/crop.shape[1], 184/crop.shape[0])
                preview = cv2.resize(crop, None, fx=size, fy=size, interpolation=cv2.INTER_AREA)
                height, width = preview.shape[:2]
                u, v = 288*i + (288-width)//2, (192-height)//2
                row[v:v+height, u:u+width] = preview
            rows.append(row)
            evidence.append(item)
            if len(rows) == 6:
                yield _encode(rows, evidence)
                rows, evidence = [], []
        if rows:
            yield _encode(rows, evidence)
    finally:
        capture.release()


def _encode(rows, evidence):
    ok, jpeg = cv2.imencode(".jpg", np.vstack(rows))
    if not ok:
        raise ValueError("Could not encode evidence")
    return Batch(evidence, jpeg.tobytes())
